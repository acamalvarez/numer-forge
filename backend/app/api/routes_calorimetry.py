"""REST endpoints for the Adiabatic Calorimetry & Enthalpy Balance solver."""

from fastapi import APIRouter, HTTPException, status

from app.data.store import get_data_store
from app.schemas.calorimetry import (
    AdiabaticFlameRequest,
    AdiabaticFlameResponse,
    AdiabaticSweep,
    CalorimetryReferenceResponse,
    CoolingCurve,
    EnergyTerm,
    ReactionCalorimetryRequest,
    ReactionCalorimetryResponse,
    ReactionSweep,
    ShomateSpeciesRecord,
    SpeciesCpCurves,
    ThermalMixingRequest,
    ThermalMixingResponse,
    ThermalMixingSweep,
)
from app.solvers.calorimetry import (
    CombustionFuel,
    ShomateRange,
    ShomateSpecies,
    ThermalBody,
    solve_adiabatic_flame,
    solve_reaction_calorimetry,
    solve_thermal_mixing,
)

router = APIRouter(tags=["Calorimetry & Enthalpy Balance"])


def _to_domain_shomate(rec: ShomateSpeciesRecord) -> ShomateSpecies:
    return ShomateSpecies(
        species_id=rec.id,
        name=rec.name,
        formula=rec.formula,
        delta_hf_298_kj_per_mol=rec.delta_hf_298_kj_per_mol,
        ranges=tuple(
            ShomateRange(
                t_min_k=r.t_min_k,
                t_max_k=r.t_max_k,
                a=r.a,
                b=r.b,
                c=r.c,
                d=r.d,
                e=r.e,
            )
            for r in rec.ranges
        ),
    )


@router.get(
    "/api/data/calorimetry",
    response_model=CalorimetryReferenceResponse,
    summary="List curated calorimetry materials, reactions, and combustion fuels",
    description=(
        "Returns validated solids/liquids, aqueous reactions, and combustion fuels "
        "loaded into memory from calorimetry_data.json."
    ),
)
def get_calorimetry_reference_data() -> CalorimetryReferenceResponse:
    store = get_data_store()
    return CalorimetryReferenceResponse(
        materials=list(store.calorimetry_materials),
        reactions=list(store.calorimetry_reactions),
        fuels=list(store.combustion_fuels),
    )


@router.post(
    "/api/solvers/calorimetry/mixing",
    response_model=ThermalMixingResponse,
    summary="Solve adiabatic thermal mixing & ice–water phase-change equilibrium",
    description=(
        "Computes exact adiabatic equilibrium temperature, latent heat of fusion, "
        "ice remaining fraction, signed energy breakdown, and a parametric mass sweep."
    ),
)
def run_thermal_mixing(payload: ThermalMixingRequest) -> ThermalMixingResponse:
    store = get_data_store()

    bath_rec = store.get_material(payload.bath_material_id)
    if bath_rec is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Unknown bath_material_id '{payload.bath_material_id}'. "
                "Query GET /api/data/calorimetry for valid IDs."
            ),
        )

    if payload.sample_material_id is not None:
        sample_rec = store.get_material(payload.sample_material_id)
        if sample_rec is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=(
                    f"Unknown sample_material_id '{payload.sample_material_id}'. "
                    "Query GET /api/data/calorimetry for valid IDs."
                ),
            )
        sample_name = sample_rec.name
        sample_cp = sample_rec.cp_j_per_g_k
    else:
        assert payload.custom_sample is not None
        sample_name = payload.custom_sample.name
        sample_cp = payload.custom_sample.cp_j_per_g_k

    sample_body = ThermalBody(
        name=sample_name,
        mass_g=payload.sample_mass_g,
        cp_j_per_g_k=sample_cp,
        initial_temp_c=payload.sample_temp_c,
    )
    bath_body = ThermalBody(
        name=bath_rec.name,
        mass_g=payload.bath_mass_g,
        cp_j_per_g_k=bath_rec.cp_j_per_g_k,
        initial_temp_c=payload.bath_temp_c,
    )

    result = solve_thermal_mixing(
        sample=sample_body,
        bath=bath_body,
        bath_is_water=(bath_rec.id == "water"),
        ice_mass_g=payload.ice_mass_g,
        ice_temp_c=payload.ice_temp_c,
        calorimeter_c_j_per_k=payload.calorimeter_c_j_per_k,
    )

    return ThermalMixingResponse(
        sample_name=sample_name,
        bath_name=bath_rec.name,
        equilibrium_temp_c=result.equilibrium_temp_c,
        equilibrium_temp_k=result.equilibrium_temp_k,
        bath_delta_t_c=result.bath_delta_t_c,
        total_heat_transferred_kj=result.total_heat_transferred_kj,
        phase_status=result.phase_status,
        ice_melted_g=result.ice_melted_g,
        ice_remaining_g=result.ice_remaining_g,
        ice_remaining_fraction=result.ice_remaining_fraction,
        energy_residual_j=result.energy_residual_j,
        energy_breakdown=[
            EnergyTerm(label=t.label, enthalpy_kj=t.enthalpy_kj, category=t.category)
            for t in result.energy_breakdown
        ],
        sweep=ThermalMixingSweep(
            x_label=result.sweep_x_label,
            x_values=list(result.sweep_x_values),
            eq_temp_c=list(result.sweep_eq_temp_c),
            ice_remaining_fraction=list(result.sweep_ice_remaining_fraction),
        ),
    )


@router.post(
    "/api/solvers/calorimetry/reaction",
    response_model=ReactionCalorimetryResponse,
    summary="Solve constant-pressure coffee-cup reaction calorimetry",
    description=(
        "Computes limiting reagent, heat released/absorbed, adiabatic temperature change, "
        "molar sweep, and simulated Newton cooling back-extrapolation curve."
    ),
)
def run_reaction_calorimetry(payload: ReactionCalorimetryRequest) -> ReactionCalorimetryResponse:
    store = get_data_store()

    if payload.reaction_id is not None:
        rxn_rec = store.get_reaction(payload.reaction_id)
        if rxn_rec is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=(
                    f"Unknown reaction_id '{payload.reaction_id}'. "
                    "Query GET /api/data/calorimetry for valid IDs."
                ),
            )
        rxn_name = rxn_rec.name
        equation = rxn_rec.equation
        delta_h = rxn_rec.delta_h_kj_per_mol
        stoich_a = rxn_rec.stoich_a
        stoich_b = rxn_rec.stoich_b
        label_a = rxn_rec.reactant_a_label
        label_b = rxn_rec.reactant_b_label
    else:
        assert payload.custom_reaction is not None
        custom = payload.custom_reaction
        rxn_name = custom.name
        equation = f"{custom.stoich_a:g} A + {custom.stoich_b:g} B → Products"
        delta_h = custom.delta_h_kj_per_mol
        stoich_a = custom.stoich_a
        stoich_b = custom.stoich_b
        label_a = "Reactant A"
        label_b = "Reactant B"

    result = solve_reaction_calorimetry(
        delta_h_rxn_kj_per_mol=delta_h,
        moles_a=payload.moles_a,
        moles_b=payload.moles_b,
        stoich_a=stoich_a,
        stoich_b=stoich_b,
        reactant_a_label=label_a,
        reactant_b_label=label_b,
        solution_volume_ml=payload.solution_volume_ml,
        initial_temp_c=payload.initial_temp_c,
        solution_density_g_per_ml=payload.solution_density_g_per_ml,
        solution_cp_j_per_g_k=payload.solution_cp_j_per_g_k,
        calorimeter_c_j_per_k=payload.calorimeter_c_j_per_k,
        cooling_rate_per_min=payload.cooling_rate_per_min,
        ambient_temp_c=payload.ambient_temp_c,
    )

    return ReactionCalorimetryResponse(
        reaction_name=rxn_name,
        equation=equation,
        delta_h_rxn_kj_per_mol=delta_h,
        limiting_reagent=result.limiting_reagent,
        reaction_extent_mol=result.reaction_extent_mol,
        heat_released_kj=result.heat_released_kj,
        initial_temp_c=result.initial_temp_c,
        final_temp_c=result.final_temp_c,
        final_temp_k=result.final_temp_k,
        delta_t_c=result.delta_t_c,
        solution_mass_g=result.solution_mass_g,
        total_heat_capacity_j_per_k=result.total_heat_capacity_j_per_k,
        energy_residual_j=result.energy_residual_j,
        energy_breakdown=[
            EnergyTerm(label=t.label, enthalpy_kj=t.enthalpy_kj, category=t.category)
            for t in result.energy_breakdown
        ],
        sweep=ReactionSweep(
            moles_a_values=list(result.sweep_moles_a),
            final_temp_c=list(result.sweep_final_temp_c),
            heat_released_kj=list(result.sweep_heat_released_kj),
        ),
        cooling_curve=CoolingCurve(
            time_min=list(result.cooling_time_min),
            measured_temp_c=list(result.cooling_measured_temp_c),
            extrapolated_temp_c=list(result.cooling_extrapolated_temp_c),
        ),
    )


@router.post(
    "/api/solvers/calorimetry/adiabatic",
    response_model=AdiabaticFlameResponse,
    summary="Solve NIST Shomate Cp(T) adiabatic flame enthalpy balance",
    description=(
        "Integrates temperature-dependent NIST Shomate heat capacity polynomials analytically "
        "to compute exact complete-combustion adiabatic flame temperature vs. constant-Cp estimate."
    ),
)
def run_adiabatic_flame(payload: AdiabaticFlameRequest) -> AdiabaticFlameResponse:
    store = get_data_store()

    fuel_rec = store.get_fuel(payload.fuel_id)
    if fuel_rec is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Unknown fuel_id '{payload.fuel_id}'. "
                "Query GET /api/data/calorimetry for valid IDs."
            ),
        )

    species_map = {
        sp_id: _to_domain_shomate(sp_rec)
        for sp_id, sp_rec in store.shomate_species_by_id.items()
    }
    fuel_domain = CombustionFuel(
        fuel_id=fuel_rec.id,
        species=species_map[fuel_rec.species_id],
        name=fuel_rec.name,
        formula=fuel_rec.formula,
        equation=fuel_rec.equation,
        nu_o2=fuel_rec.nu_o2,
        nu_co2=fuel_rec.nu_co2,
        nu_h2o=fuel_rec.nu_h2o,
    )

    result = solve_adiabatic_flame(
        fuel=fuel_domain,
        oxidizer=payload.oxidizer,
        equivalence_ratio=payload.equivalence_ratio,
        inlet_temp_k=payload.inlet_temp_k,
        species_map=species_map,
    )

    return AdiabaticFlameResponse(
        fuel_name=fuel_rec.name,
        fuel_formula=fuel_rec.formula,
        equation=fuel_rec.equation,
        oxidizer=payload.oxidizer,
        equivalence_ratio=payload.equivalence_ratio,
        percent_excess_air=result.percent_excess_air,
        inlet_temp_k=payload.inlet_temp_k,
        adiabatic_temp_k=result.adiabatic_temp_k,
        adiabatic_temp_c=result.adiabatic_temp_c,
        constant_cp_temp_k=result.constant_cp_temp_k,
        delta_h_combustion_kj_per_mol=result.delta_h_combustion_kj_per_mol,
        product_moles=result.product_moles,
        energy_residual_j=result.energy_residual_j,
        energy_breakdown=[
            EnergyTerm(label=t.label, enthalpy_kj=t.enthalpy_kj, category=t.category)
            for t in result.energy_breakdown
        ],
        sweep=AdiabaticSweep(
            equivalence_ratios=list(result.sweep_phi),
            exact_shomate_temp_k=list(result.sweep_exact_temp_k),
            constant_cp_temp_k=list(result.sweep_const_cp_temp_k),
        ),
        cp_curves=SpeciesCpCurves(
            temperatures_k=list(result.cp_temps_k),
            species_cp_j_per_mol_k={
                sp: list(vals) for sp, vals in result.species_cp_j_per_mol_k.items()
            },
        ),
    )
