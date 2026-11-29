import os
import pytest

# Point the application itself (not just the get_db override) at an isolated SQLite file.
# The FastAPI lifespan hook runs create_all/seed against settings.DATABASE_URL, so this must
# be set before any backend module is imported.
TEST_DB_PATH = os.path.abspath("./backend/test_app.db")
if os.path.exists(TEST_DB_PATH):
    try:
        os.remove(TEST_DB_PATH)
    except Exception:
        pass
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH}"
os.environ["SQLITE_FALLBACK_URL"] = f"sqlite:///{TEST_DB_PATH}"
os.environ["ENVIRONMENT"] = "test"
os.environ.setdefault("UPLOAD_DIR", os.path.abspath("./backend/test_uploads"))

# Ingestion is fail-closed in application code; tests authenticate their frames with a
# dedicated key (see DeviceKeyTestClient below).
TEST_DEVICE_KEY = "test_device_key_0123456789"
os.environ["IOT_INGEST_API_KEY"] = TEST_DEVICE_KEY
os.environ.setdefault("IOT_AUTO_PROVISION_DEVICES", "true")

from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from backend.app.db.base import Base
from backend.app.db.session import get_db, engine as engine_test
from backend.app.main import app
from backend.app.core.security import get_password_hash, create_access_token
from backend.app.models.user import User, UserRole

TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine_test)


from backend.app.models.crop import CropRegistry
from backend.app.models.farm import FarmPlot
from backend.app.models.policy import InsurancePolicy, PolicyEnrollment
from backend.app.models.claim import Claim, ClaimStatus
from backend.app.models.telemetry import SensorDevice, SensorReading
from backend.app.models.audit import AuditLog, BlockchainBlockRecord


def seed_test_catalog(db):
    """Reference catalog used only by the test suite (production starts empty)."""
    if not db.query(CropRegistry).first():
        crops = [
            ("C01", "Cotton", "Kharif", 160, 21, 38, 500, "Black Soil", 22),
            ("C02", "Paddy (Rice)", "Kharif", 125, 20, 35, 1000, "Clay Loam", 35),
            ("C03", "Maize", "Kharif / Rabi", 105, 18, 32, 600, "Sandy Loam", 20),
            ("C04", "Soybean", "Kharif", 95, 20, 32, 650, "Well-drained Loam", 24),
            ("C05", "Wheat", "Rabi", 130, 10, 26, 350, "Alluvial / Loam", 18),
            ("C06", "Pulses (Chickpea/Tur)", "Rabi", 110, 15, 30, 400, "Black Loam", 16),
            ("C07", "Sugarcane", "Perennial", 360, 20, 38, 1500, "Deep Rich Loam", 28),
            ("C08", "Vegetables (Tomato/Onion)", "Zaid / Round-year", 80, 18, 30, 500, "Loamy Sand", 25),
            ("C09", "Fruits (Pomegranate/Banana)", "Perennial", 300, 22, 36, 800, "Deep Alluvial", 26),
        ]
        for code, name, season, cycle, tmin, tmax, rain, soil, moisture in crops:
            db.add(CropRegistry(
                crop_code=code, name=name, season=season, cycle_days=cycle,
                min_temp=tmin, max_temp=tmax, min_rain=rain, soil_type=soil,
                moisture_threshold=moisture, is_active=True,
            ))
        db.flush()

    if not db.query(InsurancePolicy).first():
        db.add_all([
            InsurancePolicy(
                policy_code="POL-COTTON-2026",
                title="Kharif Cotton Parametric Drought & Heat Shield",
                underwriter_name="National Agri-Insurance Corp (NAIC)",
                license_number="IRDAI/NL-104/AGRI",
                crop_name="Cotton",
                season="Kharif 2026",
                premium_per_acre=1450.0,
                coverage_per_acre=35000.0,
                trigger_parameter="Rainfall deficit or temperature extreme",
                deductible_percent=10.0,
                valid_until="2026-12-31",
                is_active=True,
            ),
            InsurancePolicy(
                policy_code="POL-PADDY-2026",
                title="Kharif Paddy Flood & Dry Spell Shield",
                underwriter_name="National Agri-Insurance Corp (NAIC)",
                license_number="IRDAI/NL-105/AGRI",
                crop_name="Paddy (Rice)",
                season="Kharif 2026",
                premium_per_acre=1200.0,
                coverage_per_acre=30000.0,
                trigger_parameter="Excess rainfall or moisture deficit",
                deductible_percent=10.0,
                valid_until="2026-12-31",
                is_active=True,
            ),
            InsurancePolicy(
                policy_code="POL-SOYBEAN-2026",
                title="Kharif Soybean Weather Index Shield",
                underwriter_name="State Agri Insurance Co.",
                license_number="IRDAI/NL-106/AGRI",
                crop_name="Soybean",
                season="Kharif 2026",
                premium_per_acre=1100.0,
                coverage_per_acre=28000.0,
                trigger_parameter="Rainfall deficit",
                deductible_percent=10.0,
                valid_until="2026-12-31",
                is_active=True,
            ),
        ])
        db.flush()


def seed_test_fixtures(db):
    """Seeds test fixtures specifically into the isolated test database."""
    if db.query(User).filter(User.email == "patil.farmer@agrishield.org").first():
        return
    # Master crops & policies (test-only; the application itself starts empty)
    seed_test_catalog(db)

    # Test Users
    farmer = User(
        email="patil.farmer@agrishield.org",
        full_name="Basavaraj Patil",
        hashed_password=get_password_hash("farmer123"),
        role=UserRole.FARMER,
        phone="+91 98450 12345",
        aadhaar_masked="XXXX-XXXX-4819",
        district="Dharwad",
        state="Karnataka"
    )
    insurer = User(
        email="rajesh.kumar@naic.in",
        full_name="Rajesh Kumar (NAIC Underwriter)",
        hashed_password=get_password_hash("insurer123"),
        role=UserRole.INSURER,
        phone="+91 94480 23456",
        district="Bengaluru Zonal HQ",
        state="Karnataka"
    )
    admin = User(
        email="admin.sunita@agrishield.org",
        full_name="Dr. Sunita Rao (System Admin)",
        hashed_password=get_password_hash("admin123"),
        role=UserRole.ADMIN,
        phone="+91 98800 34567",
        district="Central Directorate",
        state="New Delhi"
    )
    auditor = User(
        email="v.sharma@agri.gov.in",
        full_name="V. Sharma (Govt Auditor)",
        hashed_password=get_password_hash("auditor123"),
        role=UserRole.AUDITOR,
        phone="+91 94490 45678",
        district="Audit Cell",
        state="National Oversight"
    )
    other_farmer = User(
        email="other.farmer@agrishield.org",
        full_name="Other Farmer",
        hashed_password=get_password_hash("other123"),
        role=UserRole.FARMER,
        phone="+91 90000 00001",
        district="Hassan",
        state="Karnataka"
    )
    db.add_all([farmer, insurer, admin, auditor, other_farmer])
    db.flush()

    # Test Farm Plots
    plot1 = FarmPlot(
        farmer_id=farmer.id,
        name="Green Valley North Plot",
        survey_number="SY-442/1B",
        area_acres=4.5,
        village="Navalgund",
        taluk="Navalgund",
        district="Dharwad",
        state="Karnataka",
        latitude=15.3647,
        longitude=75.1240,
        soil_type="Black Cotton Soil",
        irrigation_type="Borewell + Drip Irrigation",
        active_crop_name="Cotton"
    )
    plot2 = FarmPlot(
        farmer_id=farmer.id,
        name="Cauvery Basin South Plot",
        survey_number="SY-108/4A",
        area_acres=3.2,
        village="Srirangapatna",
        taluk="Srirangapatna",
        district="Mandya",
        state="Karnataka",
        latitude=12.3118,
        longitude=76.6529,
        soil_type="Clay Loam",
        irrigation_type="Canal Fed",
        active_crop_name="Paddy (Rice)"
    )
    db.add_all([plot1, plot2])
    db.flush()

    pol1 = db.query(InsurancePolicy).first()

    # Active coverage for both plots under policy 1 (claims require an enrollment)
    db.add_all([
        PolicyEnrollment(farmer_id=farmer.id, farm_plot_id=plot1.id, policy_id=pol1.id,
                         premium_paid=round(plot1.area_acres * pol1.premium_per_acre, 2),
                         coverage_amount=round(plot1.area_acres * pol1.coverage_per_acre, 2), status="ACTIVE"),
        PolicyEnrollment(farmer_id=farmer.id, farm_plot_id=plot2.id, policy_id=pol1.id,
                         premium_paid=round(plot2.area_acres * pol1.premium_per_acre, 2),
                         coverage_amount=round(plot2.area_acres * pol1.coverage_per_acre, 2), status="ACTIVE"),
    ])

    # Test Claims
    clm1 = Claim(
        claim_number="CLM-2026-881",
        farmer_id=farmer.id,
        farm_plot_id=plot1.id,
        policy_id=pol1.id if pol1 else 1,
        claimed_amount=140000.0,
        approved_amount=140000.0,
        damage_reason="Severe Prolonged Dry Spell & Thermal Desiccation",
        damage_event_date="2026-09-18",
        status=ClaimStatus.APPROVED,
        blockchain_tx_hash="0x7f9a882c31e9014b2d398f6190a618e3881471329a174092bbf8924083aef110",
        ai_condition_indicator="Severe Vegetative Stress (Foliage Wilting)",
        ai_loss_percentage=68.5,
        weather_correlation_score=0.94,
        officer_remarks="Verified via IMD rainfall data and ground sensor probe ESP-001. Payout authorized."
    )
    clm2 = Claim(
        claim_number="CLM-2026-882",
        farmer_id=farmer.id,
        farm_plot_id=plot2.id,
        policy_id=pol1.id if pol1 else 1,
        claimed_amount=110000.0,
        approved_amount=0.0,
        damage_reason="Flash Flood Waterlogging after Cloudburst",
        damage_event_date="2026-10-02",
        status=ClaimStatus.UNDER_REVIEW,
        blockchain_tx_hash="0x3b1154c9a87d00f912e61a4982701bf4984210d7a6e19034bc4051a8823f0019",
        ai_condition_indicator="Submersion Canopy Discoloration",
        ai_loss_percentage=42.0,
        weather_correlation_score=0.88,
        officer_remarks="Rainfall station recorded 162mm; farm node offline. Physical verification scheduled."
    )
    db.add_all([clm1, clm2])
    db.flush()

    # Test Devices
    dev1 = SensorDevice(
        device_identifier="ESP-DEV-001",
        farm_plot_id=plot1.id,
        device_type="ESP32 Solar Multi-Probe",
        battery_level="94%",
        signal_strength="Strong (4G)",
        status="Online"
    )
    dev2 = SensorDevice(
        device_identifier="ESP-DEV-002",
        farm_plot_id=plot2.id,
        device_type="Soil & Rain Node",
        battery_level="81%",
        signal_strength="Moderate (WiFi)",
        status="Online"
    )
    db.add_all([dev1, dev2])

    # Test Blocks
    b1 = BlockchainBlockRecord(
        block_number=10428,
        tx_hash="0x7f9a882c31e9014b2d398f6190a618e3881471329a174092bbf8924083aef110",
        channel_name="cropinsurancechannel",
        event_name="CLAIM_APPROVED",
        claim_number="CLM-2026-881",
        endorser_msp="Org1MSP, Org2MSP",
        status="VALID",
        timestamp="2026-09-23 14:05:22 UTC"
    )
    b2 = BlockchainBlockRecord(
        block_number=10427,
        tx_hash="0x3b1154c9a87d00f912e61a4982701bf4984210d7a6e19034bc4051a8823f0019",
        channel_name="cropinsurancechannel",
        event_name="CLAIM_SUBMITTED",
        claim_number="CLM-2026-882",
        endorser_msp="Org1MSP",
        status="VALID",
        timestamp="2026-10-04 09:30:45 UTC"
    )
    db.add_all([b1, b2])

    # Test Audit
    audit1 = AuditLog(
        actor_email="officer_rajesh@naic.in",
        actor_role="INSURER",
        action="Approved Claim Settlement",
        target_entity="CLM-2026-881",
        ip_address="103.21.144.12"
    )
    db.add(audit1)
    db.commit()


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine_test)
    db = TestingSessionLocal()
    seed_test_fixtures(db)
    db.close()
    yield
    Base.metadata.drop_all(bind=engine_test)
    engine_test.dispose()  # release the SQLite file handle (required on Windows)
    import shutil
    shutil.rmtree(os.environ["UPLOAD_DIR"], ignore_errors=True)
    if os.path.exists(TEST_DB_PATH):
        try:
            os.remove(TEST_DB_PATH)
        except Exception:
            pass


@pytest.fixture
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    class DeviceKeyTestClient:
        """Adds the device key to telemetry frames unless a test supplies its own."""

        def __init__(self, inner):
            self._inner = inner

        def post(self, url, *args, **kwargs):
            if str(url).endswith("/telemetry/ingest"):
                headers = dict(kwargs.get("headers") or {})
                headers.setdefault("X-Device-Key", TEST_DEVICE_KEY)
                kwargs["headers"] = headers
            return self._inner.post(url, *args, **kwargs)

        def __getattr__(self, name):
            return getattr(self._inner, name)

    with TestClient(app) as test_client:
        yield DeviceKeyTestClient(test_client)
    app.dependency_overrides.clear()


@pytest.fixture
def farmer_token(db_session):
    farmer = db_session.query(User).filter(User.email == "patil.farmer@agrishield.org").first()
    return create_access_token(subject=farmer.id, role=farmer.role.value)


@pytest.fixture
def insurer_token(db_session):
    insurer = db_session.query(User).filter(User.role == UserRole.INSURER).first()
    return create_access_token(subject=insurer.id, role=insurer.role.value)


@pytest.fixture
def admin_token(db_session):
    admin = db_session.query(User).filter(User.role == UserRole.ADMIN).first()
    return create_access_token(subject=admin.id, role=admin.role.value)


@pytest.fixture
def auditor_token(db_session):
    auditor = db_session.query(User).filter(User.role == UserRole.AUDITOR).first()
    return create_access_token(subject=auditor.id, role=auditor.role.value)


@pytest.fixture
def other_farmer_token(db_session):
    other = db_session.query(User).filter(User.email == "other.farmer@agrishield.org").first()
    return create_access_token(subject=other.id, role=other.role.value)
