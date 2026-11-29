# Cohort review and Phase 2 release

For a college using **Open game** (completion-based flight learning), go to **Week 1 → Results → Review & release**.

The MC **or** CC checks the five-level star summary and the **Needs attention** list, then clicks **Approve all & release Phase 2**. This single action records approval, publishes results, forms balanced crews of 3–5 with active MCs and releases those crews. Players receive an in-app notice and can continue to the arrival scene, personal avatar and jungle coding. Individual inspection and corrections remain optional.

Qualification is completion of all five levels plus cohort approval by either MC or CC. The separate weighted readiness assessments and 25-player requirement do not apply to this flow. Existing stars, trophies and XP are preserved. The scheduled programme's existing review/recovery workflow is unchanged.

Incomplete players and players with a documented staff hold stay in flight learning. Staff can release later batches when at least three more players qualify. Already released crews are preserved. Each MC can lead up to five crews; add another MC if more capacity is needed.

New submissions, changed effective level results, replay requests or holds invalidate the affected unreleased player's review. If the summary changes, staff must refresh and check it before approving. Deactivated reviewing staff invalidate their pending reviews. Approval, publication and release run in one transaction and are role-scoped and audited. Retrying the same approval request cannot create duplicate crews, and an allocation failure rolls back all three steps.

CC still configures and releases the weekly jungle sprint in **Expedition setup** using the approved crews. Players receive rotating roles upon completing the arrival scene, with subsequent rotations on sprint release. If later players join after a sprint has started, use the existing audited roster reconciliation before continuing that sprint.

Deployment requires the application update only. The programme data is stored in existing MongoDB collections; no migration, index changes or environment variables are needed. This implementation does not publish or release any live college automatically.
