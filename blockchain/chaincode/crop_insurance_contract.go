package main

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/hyperledger/fabric-contract-api-go/contractapi"
)

// MSP identities allowed to adjudicate claims (insurer org) and to close / audit (regulator org).
const (
	InsurerMSP   = "Org1MSP"
	RegulatorMSP = "Org2MSP"
)

// allowedTransitions mirrors backend/app/core/state_machine.py so the ledger enforces the same
// lifecycle graph as the API. Every settlement path passes through "Approved".
var allowedTransitions = map[string][]string{
	"Draft":                         {"Submitted"},
	"Submitted":                     {"Evidence Validation", "Evidence Verification", "Assessment Pending", "Under Review", "Approved", "Rejected"},
	"Evidence Validation":           {"Assessment Pending", "Under Review", "Field Survey Assigned", "Additional Evidence Requested", "Approved", "Rejected"},
	"Evidence Verification":         {"Assessment Pending", "Under Review", "Field Survey Assigned", "Additional Evidence Requested", "Approved", "Rejected"},
	"Assessment Pending":            {"Under Review", "Field Survey Assigned", "Additional Evidence Requested", "Approved", "Rejected"},
	"Under Review":                  {"Approved", "Rejected", "Additional Evidence Requested", "Field Survey Assigned"},
	"Additional Evidence Requested": {"Evidence Validation", "Evidence Verification", "Under Review", "Rejected"},
	"Field Survey Assigned":         {"Survey Completed", "Rejected"},
	"Survey Completed":              {"Approved", "Rejected", "Under Review"},
	"Approved":                      {"Settlement Pending", "Settlement In Progress", "Closed"},
	"Rejected":                      {"Closed", "Under Review"},
	"Settlement Pending":            {"Settled", "Rejected"},
	"Settlement In Progress":        {"Settled", "Rejected"},
	"Settled":                       {"Closed"},
	"Closed":                        {},
}

// SmartContract defines the Hyperledger Fabric chaincode for Crop Insurance
type SmartContract struct {
	contractapi.Contract
}

// PolicyAsset represents an insurance policy on the distributed ledger
type PolicyAsset struct {
	ID                string  `json:"id"`
	FarmerID          string  `json:"farmer_id"`
	CropType          string  `json:"crop_type"`
	SumInsured        float64 `json:"sum_insured"`
	PremiumAmount     float64 `json:"premium_amount"`
	TriggerConditions string  `json:"trigger_conditions"`
	Status            string  `json:"status"` // Active, Lapsed, Claimed
	CreatedAt         string  `json:"created_at"`
}

// ClaimAsset represents a parametric crop claim state on ledger
type ClaimAsset struct {
	ID                string   `json:"id"`
	ClaimNumber       string   `json:"claim_number"`
	PolicyID          string   `json:"policy_id"`
	FarmerID          string   `json:"farmer_id"`
	ClaimedAmount     float64  `json:"claimed_amount"`
	ApprovedAmount    float64  `json:"approved_amount"`
	DamageReason      string   `json:"damage_reason"`
	DamageEventDate   string   `json:"damage_event_date"`
	Status            string   `json:"status"`
	EvidenceHashes    []string `json:"evidence_hashes"`
	AIAssessmentHash  string   `json:"ai_assessment_hash"`
	TelemetryRootHash string   `json:"telemetry_root_hash"`
	LastTxID          string   `json:"last_tx_id"`
	UpdatedAt         string   `json:"updated_at"`
}

// StateTransitionRecord captures an immutable state transition. The block number is assigned by
// the ordering service, so it is not known inside chaincode; clients read it from the tx receipt.
type StateTransitionRecord struct {
	ClaimID   string `json:"claim_id"`
	FromState string `json:"from_state"`
	ToState   string `json:"to_state"`
	ActorName string `json:"actor_name"`
	ActorRole string `json:"actor_role"`
	ActorMSP  string `json:"actor_msp"`
	Remarks   string `json:"remarks"`
	TxID      string `json:"tx_id"`
	Timestamp string `json:"timestamp"`
}

// TelemetryBatchAnchor records a Merkle root hash of IoT readings
type TelemetryBatchAnchor struct {
	BatchID        string `json:"batch_id"`
	FarmPlotID     int    `json:"farm_plot_id"`
	MerkleRootHash string `json:"merkle_root_hash"`
	ReadingCount   int    `json:"reading_count"`
	Timestamp      string `json:"timestamp"`
	TxID           string `json:"tx_id"`
}

// txTimestamp returns the proposal timestamp. Every endorsing peer sees the same value, unlike
// time.Now(), which differs per peer and makes endorsements fail to match (MVCC/endorsement mismatch).
func txTimestamp(ctx contractapi.TransactionContextInterface) (string, error) {
	ts, err := ctx.GetStub().GetTxTimestamp()
	if err != nil {
		return "", fmt.Errorf("failed to read transaction timestamp: %v", err)
	}
	return time.Unix(ts.Seconds, int64(ts.Nanos)).UTC().Format(time.RFC3339), nil
}

// requireMSP rejects callers whose organisation is not in the allowed list.
func requireMSP(ctx contractapi.TransactionContextInterface, allowed ...string) (string, error) {
	mspID, err := ctx.GetClientIdentity().GetMSPID()
	if err != nil {
		return "", fmt.Errorf("failed to read client identity: %v", err)
	}
	for _, a := range allowed {
		if mspID == a {
			return mspID, nil
		}
	}
	return "", fmt.Errorf("organisation %s is not authorised for this operation", mspID)
}

func isAllowedTransition(from, to string) bool {
	for _, s := range allowedTransitions[from] {
		if s == to {
			return true
		}
	}
	return false
}

func (s *SmartContract) putClaim(ctx contractapi.TransactionContextInterface, claim *ClaimAsset) error {
	claimJSON, err := json.Marshal(claim)
	if err != nil {
		return err
	}
	return ctx.GetStub().PutState("CLAIM_"+claim.ID, claimJSON)
}

func (s *SmartContract) recordTransition(
	ctx contractapi.TransactionContextInterface,
	claim *ClaimAsset,
	fromState, toState, actorName, actorRole, actorMSP, remarks, ts string,
) error {
	txID := ctx.GetStub().GetTxID()
	record := StateTransitionRecord{
		ClaimID:   claim.ID,
		FromState: fromState,
		ToState:   toState,
		ActorName: actorName,
		ActorRole: actorRole,
		ActorMSP:  actorMSP,
		Remarks:   remarks,
		TxID:      txID,
		Timestamp: ts,
	}
	recordJSON, err := json.Marshal(record)
	if err != nil {
		return err
	}
	if err := ctx.GetStub().PutState("TRANS_"+claim.ID+"_"+txID, recordJSON); err != nil {
		return fmt.Errorf("failed to record transition: %v", err)
	}
	claim.LastTxID = txID
	return nil
}

// InitLedger initializes the ledger with genesis policy state
func (s *SmartContract) InitLedger(ctx contractapi.TransactionContextInterface) error {
	ts, err := txTimestamp(ctx)
	if err != nil {
		return err
	}
	policies := []PolicyAsset{
		{
			ID:                "POL-2026-KA-001",
			FarmerID:          "FARMER-101",
			CropType:          "Cotton",
			SumInsured:        150000.0,
			PremiumAmount:     4500.0,
			TriggerConditions: "Drought: <15mm rain in 21 days OR Soil Moisture <12%",
			Status:            "Active",
			CreatedAt:         ts,
		},
		{
			ID:                "POL-2026-KA-002",
			FarmerID:          "FARMER-102",
			CropType:          "Paddy (Rice)",
			SumInsured:        120000.0,
			PremiumAmount:     3600.0,
			TriggerConditions: "Flood: >150mm rain in 24 hours OR Submersion >48 hours",
			Status:            "Active",
			CreatedAt:         ts,
		},
	}

	for _, policy := range policies {
		policyJSON, err := json.Marshal(policy)
		if err != nil {
			return err
		}
		if err := ctx.GetStub().PutState("POLICY_"+policy.ID, policyJSON); err != nil {
			return fmt.Errorf("failed to put policy state: %v", err)
		}
	}
	return nil
}

// SubmitClaim creates a new claim on ledger
func (s *SmartContract) SubmitClaim(
	ctx contractapi.TransactionContextInterface,
	claimID string,
	claimNumber string,
	policyID string,
	farmerID string,
	claimedAmount float64,
	damageReason string,
	damageDate string,
) error {
	if claimedAmount <= 0 {
		return fmt.Errorf("claimed amount must be positive")
	}
	exists, err := s.ClaimExists(ctx, claimID)
	if err != nil {
		return err
	}
	if exists {
		return fmt.Errorf("the claim %s already exists", claimID)
	}
	ts, err := txTimestamp(ctx)
	if err != nil {
		return err
	}
	mspID, err := ctx.GetClientIdentity().GetMSPID()
	if err != nil {
		return fmt.Errorf("failed to read client identity: %v", err)
	}

	claim := &ClaimAsset{
		ID:              claimID,
		ClaimNumber:     claimNumber,
		PolicyID:        policyID,
		FarmerID:        farmerID,
		ClaimedAmount:   claimedAmount,
		ApprovedAmount:  0.0,
		DamageReason:    damageReason,
		DamageEventDate: damageDate,
		Status:          "Submitted",
		EvidenceHashes:  []string{},
		UpdatedAt:       ts,
	}
	if err := s.recordTransition(ctx, claim, "Draft", "Submitted", farmerID, "Farmer", mspID,
		"Parametric claim submitted", ts); err != nil {
		return err
	}
	return s.putClaim(ctx, claim)
}

// AnchorEvidenceHash appends the SHA-256 fingerprint of an off-chain evidence file
func (s *SmartContract) AnchorEvidenceHash(ctx contractapi.TransactionContextInterface, claimID string, sha256Hex string) error {
	if len(sha256Hex) != 64 {
		return fmt.Errorf("evidence hash must be a 64-character SHA-256 hex digest")
	}
	claim, err := s.QueryClaim(ctx, claimID)
	if err != nil {
		return err
	}
	if claim.Status == "Closed" {
		return fmt.Errorf("claim %s is closed", claimID)
	}
	ts, err := txTimestamp(ctx)
	if err != nil {
		return err
	}
	claim.EvidenceHashes = append(claim.EvidenceHashes, sha256Hex)
	claim.UpdatedAt = ts
	return s.putClaim(ctx, claim)
}

// AnchorAIAssessment binds algorithmic advisory indicators to the claim
func (s *SmartContract) AnchorAIAssessment(
	ctx contractapi.TransactionContextInterface,
	claimID string,
	assessmentHash string,
	lossPercentage float64,
) error {
	if _, err := requireMSP(ctx, InsurerMSP); err != nil {
		return err
	}
	if lossPercentage < 0 || lossPercentage > 100 {
		return fmt.Errorf("loss percentage must be within [0, 100]")
	}
	claim, err := s.QueryClaim(ctx, claimID)
	if err != nil {
		return err
	}
	ts, err := txTimestamp(ctx)
	if err != nil {
		return err
	}
	claim.AIAssessmentHash = assessmentHash
	claim.UpdatedAt = ts
	return s.putClaim(ctx, claim)
}

// TransitionClaimState advances a claim along the lifecycle graph (insurer or regulator only)
func (s *SmartContract) TransitionClaimState(
	ctx contractapi.TransactionContextInterface,
	claimID string,
	newState string,
	actorName string,
	actorRole string,
	remarks string,
) error {
	mspID, err := requireMSP(ctx, InsurerMSP, RegulatorMSP)
	if err != nil {
		return err
	}
	if newState == "Approved" {
		return fmt.Errorf("use ApproveClaim to approve a claim with a payout amount")
	}
	claim, err := s.QueryClaim(ctx, claimID)
	if err != nil {
		return err
	}
	if !isAllowedTransition(claim.Status, newState) {
		return fmt.Errorf("illegal state transition from '%s' to '%s'", claim.Status, newState)
	}
	ts, err := txTimestamp(ctx)
	if err != nil {
		return err
	}
	oldState := claim.Status
	claim.Status = newState
	claim.UpdatedAt = ts
	if newState == "Rejected" {
		claim.ApprovedAmount = 0
	}
	if err := s.recordTransition(ctx, claim, oldState, newState, actorName, actorRole, mspID, remarks, ts); err != nil {
		return err
	}
	return s.putClaim(ctx, claim)
}

// ApproveClaim authorizes an insurance payout (insurer organisation only)
func (s *SmartContract) ApproveClaim(
	ctx contractapi.TransactionContextInterface,
	claimID string,
	approvedAmount float64,
	remarks string,
) error {
	mspID, err := requireMSP(ctx, InsurerMSP)
	if err != nil {
		return err
	}
	claim, err := s.QueryClaim(ctx, claimID)
	if err != nil {
		return err
	}
	if !isAllowedTransition(claim.Status, "Approved") {
		return fmt.Errorf("claim in state '%s' cannot be approved", claim.Status)
	}
	if approvedAmount < 0 || approvedAmount > claim.ClaimedAmount {
		return fmt.Errorf("approved amount must be between 0 and the claimed amount (%.2f)", claim.ClaimedAmount)
	}
	ts, err := txTimestamp(ctx)
	if err != nil {
		return err
	}
	oldState := claim.Status
	claim.ApprovedAmount = approvedAmount
	claim.Status = "Approved"
	claim.UpdatedAt = ts
	if err := s.recordTransition(ctx, claim, oldState, "Approved", mspID, "Insurer", mspID, remarks, ts); err != nil {
		return err
	}
	return s.putClaim(ctx, claim)
}

// AnchorTelemetryMerkleRoot anchors a batch of sensor readings
func (s *SmartContract) AnchorTelemetryMerkleRoot(
	ctx contractapi.TransactionContextInterface,
	batchID string,
	farmPlotID int,
	merkleRootHash string,
	readingCount int,
) error {
	if len(merkleRootHash) != 64 {
		return fmt.Errorf("merkle root must be a 64-character SHA-256 hex digest")
	}
	existing, err := ctx.GetStub().GetState("TELEMETRY_" + batchID)
	if err != nil {
		return fmt.Errorf("failed to read from world state: %v", err)
	}
	if existing != nil {
		return fmt.Errorf("telemetry batch %s already anchored", batchID)
	}
	ts, err := txTimestamp(ctx)
	if err != nil {
		return err
	}
	record := TelemetryBatchAnchor{
		BatchID:        batchID,
		FarmPlotID:     farmPlotID,
		MerkleRootHash: merkleRootHash,
		ReadingCount:   readingCount,
		Timestamp:      ts,
		TxID:           ctx.GetStub().GetTxID(),
	}
	recordJSON, err := json.Marshal(record)
	if err != nil {
		return err
	}
	return ctx.GetStub().PutState("TELEMETRY_"+batchID, recordJSON)
}

// QueryClaim returns the claim stored in the world state
func (s *SmartContract) QueryClaim(ctx contractapi.TransactionContextInterface, claimID string) (*ClaimAsset, error) {
	claimJSON, err := ctx.GetStub().GetState("CLAIM_" + claimID)
	if err != nil {
		return nil, fmt.Errorf("failed to read from world state: %v", err)
	}
	if claimJSON == nil {
		return nil, fmt.Errorf("the claim %s does not exist", claimID)
	}

	var claim ClaimAsset
	if err := json.Unmarshal(claimJSON, &claim); err != nil {
		return nil, err
	}
	return &claim, nil
}

// ClaimExists returns true when claim with given ID exists in world state
func (s *SmartContract) ClaimExists(ctx contractapi.TransactionContextInterface, claimID string) (bool, error) {
	claimJSON, err := ctx.GetStub().GetState("CLAIM_" + claimID)
	if err != nil {
		return false, fmt.Errorf("failed to read from world state: %v", err)
	}
	return claimJSON != nil, nil
}

func main() {
	chaincode, err := contractapi.NewChaincode(&SmartContract{})
	if err != nil {
		fmt.Printf("Error creating crop insurance chaincode: %s", err.Error())
		return
	}

	if err := chaincode.Start(); err != nil {
		fmt.Printf("Error starting crop insurance chaincode: %s", err.Error())
	}
}
