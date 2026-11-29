import pytest
from fastapi import status


def test_health_check(client):
    response = client.get("/api/v1/health")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["status"] == "healthy"
    assert "database" in data
    assert data["database"] == "connected"


def test_user_registration_success(client):
    payload = {
        "email": "new.farmer@agrishield.org",
        "full_name": "Suresh Gowda",
        "password": "securepassword123",
        "role": "FARMER",
        "phone": "+91 99000 11223",
        "district": "Hassan",
        "state": "Karnataka"
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    assert data["email"] == "new.farmer@agrishield.org"
    assert data["full_name"] == "Suresh Gowda"
    assert data["role"] == "FARMER"


def test_duplicate_registration_rejected(client):
    payload = {
        "email": "patil.farmer@agrishield.org",
        "full_name": "Duplicate Patil",
        "password": "password123",
        "role": "FARMER"
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "already exists" in response.json()["detail"]


def test_login_success_and_jwt_issuance(client):
    payload = {
        "email": "patil.farmer@agrishield.org",
        "password": "farmer123"
    }
    response = client.post("/api/v1/auth/login-json", json=payload)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "patil.farmer@agrishield.org"


def test_login_invalid_password_rejected(client):
    payload = {
        "email": "patil.farmer@agrishield.org",
        "password": "wrong_password"
    }
    response = client.post("/api/v1/auth/login-json", json=payload)
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_get_me_profile(client, farmer_token):
    headers = {"Authorization": f"Bearer {farmer_token}"}
    response = client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["email"] == "patil.farmer@agrishield.org"
    assert data["role"] == "FARMER"


def test_voice_phone_only_farmer_registration_and_phone_login(client):
    reg_payload = {
        "full_name": "Rameshappa K",
        "password": "654321",
        "role": "FARMER",
        "phone": "+91 98765 43210",
        "aadhaar_masked": "XXXX-XXXX-4321",
        "district": "Dharwad",
        "state": "Karnataka"
    }
    reg_res = client.post("/api/v1/auth/register", json=reg_payload)
    assert reg_res.status_code == status.HTTP_201_CREATED
    reg_data = reg_res.json()
    assert reg_data["email"] == "farmer.9876543210@voice.agrishield.local"
    assert reg_data["phone"] == "9876543210"
    assert reg_data["role"] == "FARMER"

    # Duplicate mobile number registration must be rejected
    dup_res = client.post("/api/v1/auth/register", json=reg_payload)
    assert dup_res.status_code == status.HTTP_400_BAD_REQUEST
    assert "mobile number" in dup_res.json()["detail"]

    # Farmer can sign in using only their 10-digit mobile number and spoken PIN
    login_res = client.post("/api/v1/auth/login-json", json={
        "email": "9876543210",
        "password": "654321"
    })
    assert login_res.status_code == status.HTTP_200_OK
    assert "access_token" in login_res.json()
    assert login_res.json()["user"]["full_name"] == "Rameshappa K"


def test_registration_requires_email_or_valid_phone(client):
    bad_payload = {
        "full_name": "No Contact Farmer",
        "password": "123456",
        "role": "FARMER",
        "phone": "12345"
    }
    response = client.post("/api/v1/auth/register", json=bad_payload)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
