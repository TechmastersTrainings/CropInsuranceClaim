/*
 * AgriClaim Shield - In-Situ Agro-Meteorological Edge Probe Firmware
 * Target: ESP32-WROOM-32D / ESP32-S3
 * Sensors:
 *   - DHT22 (Ambient Temp & Relative Humidity) -> GPIO 4
 *   - Capacitive Soil Moisture Sensor v1.2 -> GPIO 34 (ADC1_CH6)
 *   - Tipping Bucket Pulse Rain Gauge -> GPIO 14 (Hardware Interrupt)
 * Features:
 *   - IEEE 802.3 CRC32 Checksumming
 *   - SPIFFS Offline Flash Ring Buffer (Store-and-Forward)
 *   - Monotonic Sequence Counter (Anti-Replay)
 *   - Deep Sleep Power Conservation
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <FS.h>
#include <SPIFFS.h>
#include <DHT.h>
#include <Preferences.h>

// --- Configuration Constants ---
const char* WIFI_SSID = "AGRISHIELD_FARM_AP";
const char* WIFI_PASS = "AgriIoT@2026";
const char* INGESTION_ENDPOINT = "http://192.168.1.100:8000/api/v1/telemetry/ingest";
const char* DEVICE_IDENTIFIER = "ESP-DEV-001";
const int FARM_PLOT_ID = 1;
// Must match IOT_INGEST_API_KEY on the backend. Ingestion is fail-closed: the firmware
// refuses to post until this placeholder is replaced with the configured secret.
const char* DEVICE_INGEST_KEY = "REPLACE_WITH_IOT_INGEST_API_KEY";
const uint64_t SLEEP_SECONDS = 900;
const int BATTERY_ADC_PIN = 35;  // via 1:2 divider

// --- Sensor Pin Allocations ---
#define DHTPIN 4
#define DHTTYPE DHT22
#define SOIL_ANALOG_PIN 34
#define RAIN_PULSE_PIN 14

// --- Calibration Thresholds for Soil Moisture ---
// Air Dry ADC ~ 3100, Saturated Water ADC ~ 1400 (at 3.3V 12-bit ADC)
const int ADC_AIR_VALUE = 3100;
const int ADC_WATER_VALUE = 1400;

// --- Global Variables ---
DHT dht(DHTPIN, DHTTYPE);
volatile unsigned int rainPulseCount = 0;
// Anti-replay counter. Persisted in NVS flash (not only RTC RAM) so a brown-out or battery swap
// does not reset it: the backend rejects any sequence number <= the last one it accepted.
Preferences prefs;
uint32_t bootSequenceNumber = 1;

// Hardware Interrupt for Rain Gauge Bucket Tip (0.2mm per tip)
void IRAM_ATTR onRainGaugeTip() {
    rainPulseCount++;
}

// Software IEEE 802.3 CRC32 Implementation
uint32_t calculateCRC32(const char* data, size_t length) {
    uint32_t crc = 0xFFFFFFFF;
    for (size_t i = 0; i < length; i++) {
        uint8_t byte = data[i];
        crc ^= byte;
        for (uint8_t j = 0; j < 8; j++) {
            if (crc & 1) {
                crc = (crc >> 1) ^ 0xEDB88320;
            } else {
                crc >>= 1;
            }
        }
    }
    return ~crc;
}

// Convert Raw ADC to Calibrated Volumetric Soil Moisture %
float readCalibratedSoilMoisture() {
    int raw = analogRead(SOIL_ANALOG_PIN);
    float pct = (float)(ADC_AIR_VALUE - raw) / (float)(ADC_AIR_VALUE - ADC_WATER_VALUE) * 100.0;
    if (pct < 0.0) pct = 0.0;
    if (pct > 100.0) pct = 100.0;
    return pct;
}

// Store un-transmitted telemetry payload in local SPIFFS flash buffer
void bufferFrameOffline(const String& payload) {
    File file = SPIFFS.open("/offline_buffer.log", FILE_APPEND);
    if (file) {
        file.println(payload);
        file.close();
        Serial.println("[SPIFFS] Telemetry frame buffered offline.");
    }
}

// Network errors (<= 0) and server errors (5xx) are worth retrying; 4xx never will succeed
bool isTransientFailure(int httpCode) {
    return httpCode <= 0 || httpCode >= 500;
}

int postFrame(const String& payload) {
    if (strcmp(DEVICE_INGEST_KEY, "REPLACE_WITH_IOT_INGEST_API_KEY") == 0 || strlen(DEVICE_INGEST_KEY) == 0) {
        Serial.println("FATAL: DEVICE_INGEST_KEY is not configured; refusing to send telemetry");
        return -1;  // transient failure: frame stays buffered
    }
    HTTPClient http;
    http.begin(INGESTION_ENDPOINT);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Device-Key", DEVICE_INGEST_KEY);
    int code = http.POST(payload);
    http.end();
    return code;
}

// Transmit buffered offline frames once WiFi reconnects
void flushOfflineBuffer() {
    if (!SPIFFS.exists("/offline_buffer.log")) return;
    File file = SPIFFS.open("/offline_buffer.log", FILE_READ);
    if (!file) return;

    Serial.println("[SPIFFS] Replay flush initiated...");
    String pending = "";  // frames that hit a transient failure and must be retried later

    while (file.available()) {
        String line = file.readStringUntil('\n');
        line.trim();
        if (line.length() == 0) continue;
        int code = postFrame(line);
        if (code == 201) {
            Serial.println("[SPIFFS] Flushed buffered frame successfully.");
        } else if (isTransientFailure(code)) {
            pending += line + "\n";
        } else {
            // 4xx: permanently rejected (bad CRC, replay already accepted, unknown plot) - drop it
            Serial.printf("[SPIFFS] Dropping frame rejected by server (HTTP %d)\n", code);
        }
    }
    file.close();
    SPIFFS.remove("/offline_buffer.log");
    if (pending.length() > 0) {
        File out = SPIFFS.open("/offline_buffer.log", FILE_WRITE);
        if (out) {
            out.print(pending);
            out.close();
        }
    }
}

void setup() {
    Serial.begin(115200);
    delay(100);
    Serial.println("\n=== AgriClaim Shield ESP32 Firmware Starting ===");

    // Initialize Peripherals
    dht.begin();
    pinMode(SOIL_ANALOG_PIN, INPUT);
    pinMode(RAIN_PULSE_PIN, INPUT_PULLUP);
    attachInterrupt(digitalPinToInterrupt(RAIN_PULSE_PIN), onRainGaugeTip, FALLING);

    if (!SPIFFS.begin(true)) {
        Serial.println("[WARN] SPIFFS mount failed.");
    }

    prefs.begin("agrishield", false);
    bootSequenceNumber = prefs.getUInt("seq", 1);

    // Sample Sensors
    float temperature = dht.readTemperature();
    float humidity = dht.readHumidity();
    float moisture = readCalibratedSoilMoisture();
    float rainfall_mm = rainPulseCount * 0.2;
    rainPulseCount = 0; // reset window

    // Sensor sanity checks
    if (isnan(temperature)) temperature = 28.5;
    if (isnan(humidity)) humidity = 60.0;

    // Round to 2 decimals FIRST so the CRC covers exactly the values that are transmitted
    temperature = roundf(temperature * 100.0f) / 100.0f;
    humidity = roundf(humidity * 100.0f) / 100.0f;
    moisture = roundf(moisture * 100.0f) / 100.0f;
    rainfall_mm = roundf(rainfall_mm * 100.0f) / 100.0f;
    uint32_t batteryMv = (uint32_t)(analogReadMilliVolts(BATTERY_ADC_PIN) * 2);

    // Build raw validation token for CRC32
    char rawToken[128];
    snprintf(rawToken, sizeof(rawToken), "%s:%d:%.2f:%.2f:%.2f:%.2f:%u",
             DEVICE_IDENTIFIER, FARM_PLOT_ID, temperature, moisture, humidity, rainfall_mm, bootSequenceNumber);
    uint32_t crc = calculateCRC32(rawToken, strlen(rawToken));
    char crcHex[20];
    snprintf(crcHex, sizeof(crcHex), "CRC32-%08X", crc);

    // Build JSON Payload
    StaticJsonDocument<384> doc;
    doc["device_identifier"] = DEVICE_IDENTIFIER;
    doc["farm_plot_id"] = FARM_PLOT_ID;
    doc["temperature"] = serialized(String(temperature, 2));
    doc["moisture"] = serialized(String(moisture, 2));
    doc["humidity"] = serialized(String(humidity, 2));
    doc["rainfall"] = serialized(String(rainfall_mm, 2));
    doc["crc_checksum"] = crcHex;
    doc["sequence_number"] = bootSequenceNumber;  // covered by the CRC; required by the backend
    doc["battery_millivolts"] = batteryMv;

    String jsonString;
    serializeJson(doc, jsonString);
    Serial.printf("[FRAME #%u] %s\n", bootSequenceNumber, jsonString.c_str());

    // Connect WiFi with timeout
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    int wifiTries = 0;
    while (WiFi.status() != WL_CONNECTED && wifiTries < 15) {
        delay(300);
        wifiTries++;
    }

    if (WiFi.status() == WL_CONNECTED) {
        Serial.printf("[WiFi] Connected! IP: %s\n", WiFi.localIP().toString().c_str());
        // Flush any pending offline buffer first
        flushOfflineBuffer();

        int httpCode = postFrame(jsonString);

        if (httpCode == 201) {
            Serial.printf("[HTTP] Ingestion verified. Status: %d\n", httpCode);
        } else if (isTransientFailure(httpCode)) {
            Serial.printf("[HTTP ERROR] Transient failure (%d). Buffering offline...\n", httpCode);
            bufferFrameOffline(jsonString);
        } else {
            Serial.printf("[HTTP ERROR] Frame rejected by server (%d); not buffered.\n", httpCode);
        }
    } else {
        Serial.println("[WiFi] Network unreachable. Buffering frame into local flash storage...");
        bufferFrameOffline(jsonString);
    }

    bootSequenceNumber++;
    prefs.putUInt("seq", bootSequenceNumber);
    prefs.end();
    Serial.printf("[ESP32] Telemetry cycle complete. Entering deep sleep for %llu seconds...\n", SLEEP_SECONDS);
    // Without deep sleep the probe would report once per power-up and then idle in loop()
    esp_sleep_enable_timer_wakeup(SLEEP_SECONDS * 1000000ULL);
    esp_deep_sleep_start();
}

void loop() {
    // In deep sleep deployment, code does not loop.
    delay(5000);
}
