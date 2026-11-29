from typing import Dict, List, Tuple, Any
from backend.app.models.user import UserRole
from backend.app.models.claim import ClaimStatus


# Directed graph of legal claim lifecycle transitions (compliant with PMFBY & Section 14).
# Every settlement path passes through "Approved": no state may jump straight to settlement.
ALLOWED_TRANSITIONS: Dict[str, List[str]] = {
    "Draft": ["Submitted"],
    "Submitted": ["Evidence Validation", "Evidence Verification", "Assessment Pending", "Under Review", "Approved", "Rejected"],
    "Evidence Validation": ["Assessment Pending", "Under Review", "Field Survey Assigned", "Additional Evidence Requested", "Approved", "Rejected"],
    "Evidence Verification": ["Assessment Pending", "Under Review", "Field Survey Assigned", "Additional Evidence Requested", "Approved", "Rejected"],
    "Assessment Pending": ["Under Review", "Field Survey Assigned", "Additional Evidence Requested", "Approved", "Rejected"],
    "Under Review": ["Approved", "Rejected", "Additional Evidence Requested", "Field Survey Assigned"],
    "Additional Evidence Requested": ["Evidence Validation", "Evidence Verification", "Under Review", "Rejected"],
    "Field Survey Assigned": ["Survey Completed", "Rejected"],
    "Survey Completed": ["Approved", "Rejected", "Under Review"],
    "Approved": ["Settlement Pending", "Settlement In Progress", "Closed"],
    "Rejected": ["Closed", "Under Review"],  # Under Review on formal appeal
    "Settlement Pending": ["Settled", "Rejected"],
    "Settlement In Progress": ["Settled", "Rejected"],
    "Settled": ["Closed"],
    "Closed": []  # Terminal archive state
}

# Role permissions per destination state
ROLE_PERMISSIONS: Dict[str, List[UserRole]] = {
    "Submitted": [UserRole.FARMER, UserRole.ADMIN],
    "Evidence Validation": [UserRole.INSURER, UserRole.ADMIN, UserRole.FARMER],
    "Evidence Verification": [UserRole.INSURER, UserRole.ADMIN, UserRole.FARMER],
    "Assessment Pending": [UserRole.INSURER, UserRole.ADMIN],
    "Under Review": [UserRole.INSURER, UserRole.ADMIN],
    "Additional Evidence Requested": [UserRole.INSURER, UserRole.ADMIN],
    "Field Survey Assigned": [UserRole.INSURER, UserRole.ADMIN],
    "Survey Completed": [UserRole.INSURER, UserRole.ADMIN],
    "Approved": [UserRole.INSURER, UserRole.ADMIN],
    "Rejected": [UserRole.INSURER, UserRole.ADMIN],
    "Settlement Pending": [UserRole.INSURER, UserRole.ADMIN],
    "Settlement In Progress": [UserRole.INSURER, UserRole.ADMIN],
    "Settled": [UserRole.INSURER, UserRole.ADMIN],
    "Closed": [UserRole.INSURER, UserRole.ADMIN]
}

# A farmer may only move their own claim out of these states (submit a draft, or
# re-submit after an officer requested more evidence).
FARMER_SOURCE_STATES = {"Draft", "Additional Evidence Requested"}

# Every graph node must be a persisted ClaimStatus value
_ENUM_VALUES = {s.value for s in ClaimStatus}
assert set(ALLOWED_TRANSITIONS) <= _ENUM_VALUES, "State graph references unknown claim states"
assert all(set(v) <= _ENUM_VALUES for v in ALLOWED_TRANSITIONS.values()), "State graph references unknown claim states"


class ClaimStateMachine:
    """Enforces mathematical and governance invariants of the claim lifecycle."""

    GRAPH_VIOLATION = 422
    ROLE_VIOLATION = 403

    @classmethod
    def _role_permitted(cls, current_state: str, target_state: str, actor_role: UserRole) -> bool:
        if actor_role == UserRole.ADMIN:
            return True
        if actor_role not in ROLE_PERMISSIONS.get(target_state, [UserRole.ADMIN]):
            return False
        if actor_role == UserRole.FARMER and current_state not in FARMER_SOURCE_STATES:
            return False
        return True

    @classmethod
    def check_transition(
        cls,
        current_state: str,
        target_state: str,
        actor_role: UserRole
    ) -> Tuple[bool, int, str]:
        """Returns (ok, http_status_on_failure, message). Graph adjacency is checked before role authority."""
        valid_next_states = ALLOWED_TRANSITIONS.get(current_state, [])
        if target_state not in valid_next_states:
            return False, cls.GRAPH_VIOLATION, (
                f"Illegal state transition from '{current_state}' to '{target_state}'. "
                f"Allowed next states: {valid_next_states}"
            )

        if not cls._role_permitted(current_state, target_state, actor_role):
            permitted_roles = ROLE_PERMISSIONS.get(target_state, [UserRole.ADMIN])
            return False, cls.ROLE_VIOLATION, (
                f"Actor role '{actor_role.value}' is unauthorized to transition claim from "
                f"'{current_state}' to '{target_state}'. Required roles: {[r.value for r in permitted_roles]}"
            )

        return True, 200, "Transition authorized"

    @classmethod
    def is_valid_transition(
        cls,
        current_state: str,
        target_state: str,
        actor_role: UserRole
    ) -> Tuple[bool, str]:
        """Validates state graph adjacency and role authority."""
        ok, _, msg = cls.check_transition(current_state, target_state, actor_role)
        return ok, msg

    @classmethod
    def get_allowed_transitions(cls, current_state: str, actor_role: UserRole) -> List[str]:
        """Returns the list of valid destination states authorized for the specified actor role."""
        candidates = ALLOWED_TRANSITIONS.get(current_state, [])
        return [s for s in candidates if cls._role_permitted(current_state, s, actor_role)]

    @classmethod
    def get_full_graph(cls) -> Dict[str, Any]:
        """Returns serializable graph structure for frontend lifecycle visualization."""
        return {
            "transitions": ALLOWED_TRANSITIONS,
            "roles": {k: [r.value for r in v] for k, v in ROLE_PERMISSIONS.items()},
            "farmer_source_states": sorted(FARMER_SOURCE_STATES),
        }
