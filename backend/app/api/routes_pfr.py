"""REST endpoints for the Plug Flow Reactor (PFR) Conversion & Sizing solver."""

from fastapi import APIRouter, HTTPException, status

from app.data.store import get_data_store
from app.schemas.pfr import (
    PfrReactionRecord,
    PfrSimulationRequest,
    PfrSimulationResponse,
    PfrSizingSummary,
)
from app.solvers.pfr import FeedConditions, ReactionKinetics, simulate_pfr

router = APIRouter(tags=["Plug Flow Reactor (PFR)"])


@router.get(
    "/api/data/pfr/reactions",
    response_model=list[PfrReactionRecord],
    summary="List curated PFR reaction kinetics presets",
    description=(
        "Returns validated liquid- and gas-phase reaction engineering presets "
        "loaded into memory from pfr_reactions.json."
    ),
)
def list_pfr_reactions() -> list[PfrReactionRecord]:
    return list(get_data_store().pfr_reactions)


@router.post(
    "/api/solvers/pfr",
    response_model=PfrSimulationResponse,
    summary="Integrate coupled 1D PFR mole, energy, and pressure-drop ODEs",
    description=(
        "Solves steady-state conversion X(V), temperature T(V), pressure ratio P/P₀(V), "
        "equilibrium conversion X_eq(T), Levenspiel plot coordinates, and exact PFR vs. CSTR "
        "target-conversion sizing via scipy.integrate.solve_ivp."
    ),
)
def run_pfr_simulation(payload: PfrSimulationRequest) -> PfrSimulationResponse:
    store = get_data_store()

    if payload.reaction_id is not None:
        rec = store.get_pfr_reaction(payload.reaction_id)
        if rec is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=(
                    f"Unknown reaction_id '{payload.reaction_id}'. "
                    "Query GET /api/data/pfr/reactions for valid IDs."
                ),
            )
        kinetics = ReactionKinetics(
            name=rec.name,
            equation=rec.equation,
            phase=rec.phase,
            reversible=rec.reversible,
            species_a=rec.species_a,
            species_b=rec.species_b,
            species_c=rec.species_c,
            species_d=rec.species_d,
            nu_b=rec.nu_b,
            nu_c=rec.nu_c,
            nu_d=rec.nu_d,
            order_a=rec.order_a,
            order_b=rec.order_b,
            order_c=rec.order_c,
            order_d=rec.order_d,
            k_ref=rec.k_ref,
            t_ref_k=rec.t_ref_k,
            ea_kj_per_mol=rec.ea_kj_per_mol,
            delta_h_rxn_kj_per_mol=rec.delta_h_rxn_kj_per_mol,
            kc_ref=rec.kc_ref,
            cp_mix_j_per_mol_a_k=rec.cp_mix_j_per_mol_a_k,
        )
    else:
        assert payload.custom_reaction is not None
        c = payload.custom_reaction
        lhs = f"A + {c.nu_b:g} B" if c.nu_b > 0 else "A"
        rhs_parts = []
        if c.nu_c > 0:
            rhs_parts.append(f"{c.nu_c:g} C")
        if c.nu_d > 0:
            rhs_parts.append(f"{c.nu_d:g} D")
        rhs = " + ".join(rhs_parts) if rhs_parts else "Products"
        arrow = "⇌" if c.reversible else "→"
        kinetics = ReactionKinetics(
            name=c.name,
            equation=f"{lhs} {arrow} {rhs}",
            phase=c.phase,
            reversible=c.reversible,
            species_a="A",
            species_b="B" if c.nu_b > 0 else None,
            species_c="C",
            species_d="D" if c.nu_d > 0 else None,
            nu_b=c.nu_b,
            nu_c=c.nu_c,
            nu_d=c.nu_d,
            order_a=c.order_a,
            order_b=c.order_b,
            order_c=c.order_c,
            order_d=c.order_d,
            k_ref=c.k_ref,
            t_ref_k=c.t_ref_k,
            ea_kj_per_mol=c.ea_kj_per_mol,
            delta_h_rxn_kj_per_mol=c.delta_h_rxn_kj_per_mol,
            kc_ref=c.kc_ref,
            cp_mix_j_per_mol_a_k=c.cp_mix_j_per_mol_a_k,
        )

    feed = FeedConditions(
        fa0_mol_per_s=payload.fa0_mol_per_s,
        ca0_mol_per_l=payload.ca0_mol_per_l,
        theta_b=payload.theta_b,
        ya0=payload.ya0,
        t0_k=payload.t0_k,
        reactor_volume_l=payload.reactor_volume_l,
        target_conversion=payload.target_conversion,
        thermal_mode=payload.thermal_mode,
        ua_w_per_l_k=payload.ua_w_per_l_k,
        ta_k=payload.ta_k,
        alpha_p_per_l=payload.alpha_p_per_l,
    )

    result = simulate_pfr(kinetics=kinetics, feed=feed)

    return PfrSimulationResponse(
        reaction_name=kinetics.name,
        equation=kinetics.equation,
        phase=kinetics.phase,
        reversible=kinetics.reversible,
        thermal_mode=payload.thermal_mode,
        epsilon=result.epsilon,
        volumetric_flow_v0_l_per_s=result.volumetric_flow_v0_l_per_s,
        space_time_s=result.space_time_s,
        outlet_conversion=result.outlet_conversion,
        outlet_eq_conversion=result.outlet_eq_conversion,
        inlet_temp_k=result.inlet_temp_k,
        outlet_temp_k=result.outlet_temp_k,
        peak_temp_k=result.peak_temp_k,
        peak_temp_volume_l=result.peak_temp_volume_l,
        outlet_pressure_ratio=result.outlet_pressure_ratio,
        terminated_early=result.terminated_early,
        termination_reason=result.termination_reason,
        sizing=PfrSizingSummary(
            target_conversion=result.sizing.target_conversion,
            reached=result.sizing.reached,
            pfr_volume_l=result.sizing.pfr_volume_l,
            cstr_volume_l=result.sizing.cstr_volume_l,
            cstr_to_pfr_ratio=result.sizing.cstr_to_pfr_ratio,
            note=result.sizing.note,
        ),
        volumes_l=list(result.volumes_l),
        conversions=list(result.conversions),
        equilibrium_conversions=(
            list(result.equilibrium_conversions)
            if result.equilibrium_conversions is not None
            else None
        ),
        temperatures_k=list(result.temperatures_k),
        pressure_ratios=list(result.pressure_ratios),
        rates_mol_per_l_s=list(result.rates_mol_per_l_s),
        concentrations_m={sp: list(vals) for sp, vals in result.concentrations_m.items()},
        levenspiel_y=list(result.levenspiel_y),
        heat_gen_w_per_l=list(result.heat_gen_w_per_l),
        heat_rem_w_per_l=list(result.heat_rem_w_per_l),
    )
