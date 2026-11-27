# Pending 4.3.1 deployment

Frontend changes were built and tested in the workspace before the executor became unavailable. The new prebuilt site was not published. Rebuild site/ from this source before merging to main.

Backend migration mortplash_persistent_theme_rotation has already been installed and verified on production: every theme once per cycle, exclude ten most recent themes across cycle boundaries. The live verifier ran 43 draws in a rolled-back transaction. Do not deploy backend again solely to resume frontend work.

Browser test passed: removed visual labels while preserving accessible names; same lobby Audio instance and currentTime across entry → host login → entry. Backend tests passed two unique 21-theme cycles and a ten-draw cooldown.
