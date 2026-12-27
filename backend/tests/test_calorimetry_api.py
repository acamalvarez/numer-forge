"""FastAPI integration and validation tests for Calorimetry endpoints."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


def test_calorimetry_reference_data_and_catalog_status(client: TestClient) -> None:
    problems = client.get("/api/problems").json()
    cal = next(p for p in problems if p["slug"] == "calorimetry-enthalpy")
    assert cal["status"] == "available"
    assert cal["route"] == "/problems/calorimetry-enthalpy"

    ref = client.get("/api/data/calorimetry")
    assert ref.status_code == 200
    body = ref.json()
    assert len(body["materials"]) >= 10
    assert len(body["reactions"]) >= 5
    assert len(body["fuels"]) >= 5


def test_calorimetry_mixing_endpoint(client: TestClient) -> None:
    resp = client.post(
        "/api/solvers/calorimetry/mixing",
        json={
            "sample_material_id": "copper",
            "sample_mass_g": 100.0,
            "sample_temp_c": 100.0,
            "bath_material_id": "water",
            "bath_mass_g": 200.0,
            "bath_temp_c": 20.0,
            "ice_mass_g": 0.0,
            "ice_temp_c": 0.0,
            "calorimeter_c_j_per_k": 0.0,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["equilibrium_temp_c"] == pytest.approx(23.5188, abs=0.01)
    assert body["phase_status"] == "no_phase_change"
    assert len(body["sweep"]["x_values"]) == len(body["sweep"]["eq_temp_c"])


def test_calorimetry_reaction_endpoint(client: TestClient) -> None:
    resp = client.post(
        "/api/solvers/calorimetry/reaction",
        json={
            "reaction_id": "hcl_naoh_neutralization",
            "moles_a": 0.05,
            "moles_b": 0.05,
            "solution_volume_ml": 100.0,
            "initial_temp_c": 25.0,
            "calorimeter_c_j_per_k": 25.0,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["limiting_reagent"] == "Stoichiometric (Equimolar)"
    assert body["delta_t_c"] == pytest.approx(2866.0 / (418.4 + 25.0), abs=0.01)
    assert len(body["cooling_curve"]["time_min"]) == len(body["cooling_curve"]["measured_temp_c"])


def test_calorimetry_adiabatic_flame_endpoint(client: TestClient) -> None:
    resp = client.post(
        "/api/solvers/calorimetry/adiabatic",
        json={
            "fuel_id": "methane",
            "oxidizer": "air",
            "equivalence_ratio": 1.0,
            "inlet_temp_k": 298.15,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert 2280.0 <= body["adiabatic_temp_k"] <= 2360.0
    assert body["constant_cp_temp_k"] > body["adiabatic_temp_k"]
    assert "CO₂(g)" in body["cp_curves"]["species_cp_j_per_mol_k"]


@pytest.mark.parametrize(
    ("path", "payload"),
    [
        # Unknown material ID
        (
            "/api/solvers/calorimetry/mixing",
            {
                "sample_material_id": "unobtainium",
                "sample_mass_g": 50.0,
                "sample_temp_c": 100.0,
                "bath_material_id": "water",
                "bath_mass_g": 200.0,
                "bath_temp_c": 20.0,
            },
        ),
        # Unphysical temperature below absolute zero
        (
            "/api/solvers/calorimetry/mixing",
            {
                "sample_material_id": "copper",
                "sample_mass_g": 50.0,
                "sample_temp_c": -300.0,
                "bath_material_id": "water",
                "bath_mass_g": 200.0,
                "bath_temp_c": 20.0,
            },
        ),
        # Ice added to non-water bath
        (
            "/api/solvers/calorimetry/mixing",
            {
                "sample_material_id": "copper",
                "sample_mass_g": 50.0,
                "sample_temp_c": 80.0,
                "bath_material_id": "ethanol",
                "bath_mass_g": 200.0,
                "bath_temp_c": 20.0,
                "ice_mass_g": 20.0,
                "ice_temp_c": 0.0,
            },
        ),
        # Unknown reaction ID
        (
            "/api/solvers/calorimetry/reaction",
            {
                "reaction_id": "unknown_rxn",
                "moles_a": 0.1,
                "moles_b": 0.1,
                "solution_volume_ml": 100.0,
                "initial_temp_c": 25.0,
            },
        ),
        # Unknown fuel ID
        (
            "/api/solvers/calorimetry/adiabatic",
            {
                "fuel_id": "rocket_fuel_x",
                "oxidizer": "air",
                "equivalence_ratio": 1.0,
                "inlet_temp_k": 298.15,
            },
        ),
        # Out-of-range equivalence ratio
        (
            "/api/solvers/calorimetry/adiabatic",
            {
                "fuel_id": "methane",
                "oxidizer": "air",
                "equivalence_ratio": 1.5,
                "inlet_temp_k": 298.15,
            },
        ),
    ],
)
def test_calorimetry_validation_errors_return_422(
    client: TestClient, path: str, payload: dict[str, object]
) -> None:
    resp = client.post(path, json=payload)
    assert resp.status_code == 422
