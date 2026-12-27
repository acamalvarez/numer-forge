"""FastAPI integration and validation tests for NumerForge endpoints."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


def test_health_endpoint(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["compounds_loaded"] >= 14
    assert body["problems_loaded"] >= 1


def test_problems_catalog_endpoint(client: TestClient) -> None:
    resp = client.get("/api/problems")
    assert resp.status_code == 200
    problems = resp.json()
    slugs = [p["slug"] for p in problems]
    assert "acid-base-titration" in slugs
    flagship = next(p for p in problems if p["slug"] == "acid-base-titration")
    assert flagship["status"] == "available"


def test_compounds_endpoint_and_type_filter(client: TestClient) -> None:
    all_resp = client.get("/api/data/compounds")
    assert all_resp.status_code == 200
    all_ids = {c["id"] for c in all_resp.json()}
    for required_id in (
        "hcl",
        "hno3",
        "naoh",
        "koh",
        "acetic_acid",
        "formic_acid",
        "hydrofluoric_acid",
        "benzoic_acid",
        "hypochlorous_acid",
        "carbonic_acid",
        "phosphoric_acid",
        "ammonia",
        "pyridine",
        "methylamine",
    ):
        assert required_id in all_ids

    weak_bases = client.get("/api/data/compounds", params={"type": "weak_base"})
    assert weak_bases.status_code == 200
    data = weak_bases.json()
    assert len(data) >= 3
    assert all(c["type"] == "weak_base" for c in data)


def test_titration_api_acetic_acid_plus_naoh(client: TestClient) -> None:
    resp = client.post(
        "/api/solvers/titration",
        json={
            "analyte_id": "acetic_acid",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.1,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["analyte"]["id"] == "acetic_acid"
    assert body["titrant"]["id"] == "naoh"
    assert len(body["volumes_ml"]) == len(body["ph_values"]) == len(body["dph_dv"])
    assert body["species_fractions"] is not None

    kp = body["key_points"]
    assert kp["initial"]["ph"] == pytest.approx(2.883, abs=0.01)
    assert kp["half_equivalence_points"][0]["volume_ml"] == pytest.approx(12.5, abs=1e-6)
    assert kp["half_equivalence_points"][0]["ph"] == pytest.approx(4.76, abs=0.01)
    assert kp["equivalence_points"][0]["volume_ml"] == pytest.approx(25.0, abs=1e-6)
    assert kp["equivalence_points"][0]["ph"] == pytest.approx(8.73, abs=0.01)


def test_titration_api_dilute_hcl_and_ammonia(client: TestClient) -> None:
    # Dilute 1e-8 M HCl
    resp_hcl = client.post(
        "/api/solvers/titration",
        json={
            "analyte_id": "hcl",
            "analyte_concentration_m": 1e-8,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 1e-8,
        },
    )
    assert resp_hcl.status_code == 200
    assert resp_hcl.json()["key_points"]["initial"]["ph"] == pytest.approx(6.978, abs=0.005)
    assert resp_hcl.json()["species_fractions"] is None

    # 0.1 M NH3 + 0.1 M HCl
    resp_nh3 = client.post(
        "/api/solvers/titration",
        json={
            "analyte_id": "ammonia",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "hcl",
            "titrant_concentration_m": 0.1,
        },
    )
    assert resp_nh3.status_code == 200
    eq = resp_nh3.json()["key_points"]["equivalence_points"][0]
    assert eq["volume_ml"] == pytest.approx(25.0, abs=1e-6)
    assert eq["ph"] == pytest.approx(5.276, abs=0.01)


def test_titration_api_custom_polyprotic_analyte(client: TestClient) -> None:
    resp = client.post(
        "/api/solvers/titration",
        json={
            "custom_analyte": {
                "name": "Custom Diprotic Acid",
                "type": "weak_acid",
                "pka_values": [3.0, 8.0],
            },
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 20.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.1,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["analyte"]["id"] is None
    assert body["analyte"]["name"] == "Custom Diprotic Acid"
    assert len(body["key_points"]["equivalence_points"]) == 2
    assert body["key_points"]["equivalence_points"][0]["volume_ml"] == pytest.approx(20.0)
    assert body["key_points"]["equivalence_points"][1]["volume_ml"] == pytest.approx(40.0)


def test_expanded_compounds_and_diprotic_strong_acid(client: TestClient) -> None:
    """Verify newly added compounds load with converted pK values and diprotic H2SO4 valence."""
    compounds = client.get("/api/data/compounds").json()
    assert len(compounds) == 38
    by_id = {c["id"]: c for c in compounds}

    assert by_id["phenol"]["pka_values"] == [10.0]
    assert by_id["aniline"]["pkb_values"] == [9.13]
    assert by_id["hydrocyanic_acid"]["formula"] == "HCN"
    assert by_id["hydrocyanic_acid"]["pka_values"] == [9.21]
    assert by_id["chloroacetic_acid"]["formula"] == "CH₂ClCOOH"
    assert by_id["sulfuric_acid"]["valence"] == 2
    assert by_id["selenic_acid"]["valence"] == 2

    # 25 mL of 0.1 M H2SO4 (diprotic strong acid) + 0.1 M NaOH -> single Eq at 50.0 mL, pH = 7.00
    resp_h2so4 = client.post(
        "/api/solvers/titration",
        json={
            "analyte_id": "sulfuric_acid",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.1,
        },
    )
    assert resp_h2so4.status_code == 200
    kp = resp_h2so4.json()["key_points"]
    assert kp["initial"]["ph"] == pytest.approx(0.699, abs=0.01)
    assert len(kp["equivalence_points"]) == 1
    assert kp["equivalence_points"][0]["volume_ml"] == pytest.approx(50.0, abs=1e-6)
    assert kp["equivalence_points"][0]["ph"] == pytest.approx(7.0, abs=1e-4)

    # Using H2SO4 as titrant against 25 mL of 0.1 M NaOH -> Eq at 12.5 mL, pH = 7.00
    resp_titrant = client.post(
        "/api/solvers/titration",
        json={
            "analyte_id": "naoh",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "sulfuric_acid",
            "titrant_concentration_m": 0.1,
        },
    )
    assert resp_titrant.status_code == 200
    eq_t = resp_titrant.json()["key_points"]["equivalence_points"][0]
    assert eq_t["volume_ml"] == pytest.approx(12.5, abs=1e-6)
    assert eq_t["ph"] == pytest.approx(7.0, abs=1e-4)


@pytest.mark.parametrize(
    "payload",
    [
        # Negative analyte concentration
        {
            "analyte_id": "hcl",
            "analyte_concentration_m": -0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.1,
        },
        # Zero titrant concentration
        {
            "analyte_id": "hcl",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.0,
        },
        # Mismatched acid + acid
        {
            "analyte_id": "acetic_acid",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "hcl",
            "titrant_concentration_m": 0.1,
        },
        # Mismatched base + base
        {
            "analyte_id": "ammonia",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.1,
        },
        # Weak titrant not allowed
        {
            "analyte_id": "hcl",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "ammonia",
            "titrant_concentration_m": 0.1,
        },
        # Unknown analyte ID
        {
            "analyte_id": "unobtainium_acid",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.1,
        },
        # Unknown titrant ID
        {
            "analyte_id": "hcl",
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "magic_base",
            "titrant_concentration_m": 0.1,
        },
        # Neither analyte_id nor custom_analyte provided
        {
            "analyte_concentration_m": 0.1,
            "analyte_volume_ml": 25.0,
            "titrant_id": "naoh",
            "titrant_concentration_m": 0.1,
        },
    ],
)
def test_titration_api_validation_errors_return_422(
    client: TestClient, payload: dict[str, object]
) -> None:
    resp = client.post("/api/solvers/titration", json=payload)
    assert resp.status_code == 422
