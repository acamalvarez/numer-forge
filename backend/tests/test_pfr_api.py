"""FastAPI integration and validation tests for Plug Flow Reactor (PFR) endpoints."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


def test_pfr_catalog_and_reactions_endpoint(client: TestClient) -> None:
    problems = client.get("/api/problems").json()
    pfr = next(p for p in problems if p["slug"] == "pfr-reactor-sizing")
    assert pfr["status"] == "available"
    assert pfr["route"] == "/problems/pfr-reactor-sizing"

    resp = client.get("/api/data/pfr/reactions")
    assert resp.status_code == 200
    reactions = resp.json()
    assert len(reactions) == 5
    ids = {r["id"] for r in reactions}
    assert {
        "acetic_anhydride_hydrolysis",
        "propylene_glycol_synthesis",
        "n_butane_isomerization",
        "ethane_pyrolysis",
        "ethylene_oxide_synthesis",
    }.issubset(ids)


def test_pfr_api_curated_presets(client: TestClient) -> None:
    # Acetic anhydride isothermal benchmark
    resp_iso = client.post(
        "/api/solvers/pfr",
        json={
            "reaction_id": "acetic_anhydride_hydrolysis",
            "thermal_mode": "isothermal",
            "fa0_mol_per_s": 0.05,
            "ca0_mol_per_l": 1.0,
            "theta_b": 22.0,
            "ya0": 1.0,
            "t0_k": 298.15,
            "reactor_volume_l": 40.0,
            "target_conversion": 0.80,
        },
    )
    assert resp_iso.status_code == 200
    body = resp_iso.json()
    assert body["sizing"]["reached"] is True
    assert body["sizing"]["pfr_volume_l"] == pytest.approx(30.60, abs=0.1)
    assert body["sizing"]["cstr_to_pfr_ratio"] == pytest.approx(2.485, abs=0.02)

    # n-Butane adiabatic reversible equilibrium benchmark
    resp_rev = client.post(
        "/api/solvers/pfr",
        json={
            "reaction_id": "n_butane_isomerization",
            "thermal_mode": "adiabatic",
            "fa0_mol_per_s": 0.50,
            "ca0_mol_per_l": 9.3,
            "theta_b": 0.0,
            "ya0": 1.0,
            "t0_k": 330.0,
            "reactor_volume_l": 40.0,
            "target_conversion": 0.65,
        },
    )
    assert resp_rev.status_code == 200
    rev_body = resp_rev.json()
    assert rev_body["reversible"] is True
    assert rev_body["equilibrium_conversions"] is not None
    assert rev_body["outlet_conversion"] <= rev_body["outlet_eq_conversion"] + 1e-6


def test_pfr_api_custom_kinetics(client: TestClient) -> None:
    resp = client.post(
        "/api/solvers/pfr",
        json={
            "custom_reaction": {
                "name": "Custom First-Order",
                "phase": "liquid",
                "reversible": False,
                "order_a": 1.0,
                "k_ref": 0.05,
                "t_ref_k": 300.0,
                "ea_kj_per_mol": 45.0,
                "delta_h_rxn_kj_per_mol": -35.0,
                "cp_mix_j_per_mol_a_k": 900.0,
            },
            "thermal_mode": "adiabatic",
            "fa0_mol_per_s": 0.1,
            "ca0_mol_per_l": 1.0,
            "t0_k": 300.0,
            "reactor_volume_l": 10.0,
            "target_conversion": 0.70,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["reaction_name"] == "Custom First-Order"
    assert body["outlet_temp_k"] > 300.0


@pytest.mark.parametrize(
    "payload",
    [
        # Unknown reaction ID
        {
            "reaction_id": "unknown_kinetics",
            "thermal_mode": "isothermal",
            "fa0_mol_per_s": 0.1,
            "ca0_mol_per_l": 1.0,
            "t0_k": 300.0,
            "reactor_volume_l": 10.0,
        },
        # Invalid target conversion >= 1
        {
            "reaction_id": "acetic_anhydride_hydrolysis",
            "thermal_mode": "isothermal",
            "fa0_mol_per_s": 0.1,
            "ca0_mol_per_l": 1.0,
            "t0_k": 300.0,
            "reactor_volume_l": 10.0,
            "target_conversion": 1.05,
        },
        # Negative flow rate
        {
            "reaction_id": "acetic_anhydride_hydrolysis",
            "thermal_mode": "isothermal",
            "fa0_mol_per_s": -0.1,
            "ca0_mol_per_l": 1.0,
            "t0_k": 300.0,
            "reactor_volume_l": 10.0,
        },
        # Neither reaction_id nor custom_reaction
        {
            "thermal_mode": "isothermal",
            "fa0_mol_per_s": 0.1,
            "ca0_mol_per_l": 1.0,
            "t0_k": 300.0,
            "reactor_volume_l": 10.0,
        },
    ],
)
def test_pfr_api_validation_errors_return_422(
    client: TestClient, payload: dict[str, object]
) -> None:
    resp = client.post("/api/solvers/pfr", json=payload)
    assert resp.status_code == 422
