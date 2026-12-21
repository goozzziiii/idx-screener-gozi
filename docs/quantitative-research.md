# Research conventions · v1.6 B

From the project root, run `python -m backend.gozi.quant PRIVATE_ROOT --through YYYY-MM-DD` against an existing Personal store. The command reads one selected SQLite snapshot without writing. Keep reports and caches outside the checkout.

## Session panel · gozi.returns/1

IHSG dates through the inclusive cutoff define the observed IDX session grid. This is not an official holiday calendar. A missing IHSG day cannot be distinguished from a closure. Do not interpret 20 sessions as 20 calendar days. Off-grid equity bars are counted separately. Each missing, non-finite or nonpositive observation breaks the chain. No forward fill. Coverage includes pre-listing and post-suspension gaps and reports trailing eligibility for 20 complete paired changes. A symbol need not be current to contribute an earlier complete window.

Simple return is close divided by the preceding session close minus one. Log return is the natural logarithm of the price ratio. Cumulative return rebases to zero at each uninterrupted segment start. Excess is the arithmetic difference versus IHSG. Rolling windows require every observation unless a minimum is explicitly set. Annualization assumes 252 sessions by convention, compounds log growth geometrically and scales sample standard deviation by the square root of 252. At least two complete returns are required.

Only outcome labels inspect subsequent sessions. From the event close to close at +1, +3, +5, +10, +20 or +60 sessions require both complete paths. Report missing paths separately from endpoints beyond the cutoff. These measures omit implementation costs and are not simulated order fills.

Source basis is archive-unverified. Treat all comparisons as descriptive. No total return, split correction or point-in-time constituent history is implied. Explicit raw and adjusted inputs cannot mix. The surviving archive can overrepresent listed winners and lacks historical publication vintages. Revisions change input identity, so reconstructed prefixes describe this archive only. NumPy and pandas fixtures in tests/test_quant.py check formulas, censoring, gaps, prefix invariance and revision sensitivity.
