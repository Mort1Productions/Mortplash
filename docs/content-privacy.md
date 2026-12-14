# Mortplash content privacy

## Public release
Public Quiz uses reviewed, explicitly public questions and approved branding/generic avatars. The initial 384-question compatibility snapshot is not a full manual suitability review.

## Private content
Mort1 alone hosts Classic/private material. All custom words, questions, user suggestions and internal jokes are private by default. Do not reuse them in Quiz unless separately reviewed and approved. The database migration records public/private on quiz questions; changes require reapproval. The word bank is not a public source.

## Assets and repository
Colleague portraits and inactive faces are retained as source, excluded from the built site. This is not retroactive deletion from the deployed site or Git history. Move confidential assets to private storage; a public repo and its old commits cannot protect them. Mixed theme and round/minigame atlases contain internal imagery; split into reviewed public art and access-controlled private art before claiming complete confidentiality. Private room participants can still see material shared with them.

## Release checklist
- Review public quiz questions/answers/explanations for audience suitability.
- Check generated assets and JS for private strings and identifiable portraits.
- Verify repository visibility and access-control on storage.
- Test authenticated Mort1/Quiz-only permissions and public-only scheduling; keep gameplay and audio unchanged.
- Publish only after explicit deploy instruction and verify live access.
