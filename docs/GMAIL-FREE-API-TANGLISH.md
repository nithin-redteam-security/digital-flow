# Gmail Free API — DIGITAL FLOW (100% real, ₹0)

Gmail API free dhaan. Payment / billing account thevai illa.
App "Testing" mode-la irundha, test user-aa add panna un Gmail accounts-ku
real-aa work aagum. Public ellarukum open panna dhaan Google verification venum.

## Steps (Google Cloud Console)

1. https://console.cloud.google.com/projectcreate — Project name: `digital-flow` → Create.
2. APIs & Services → Library → **Gmail API** → Enable.
3. APIs & Services → OAuth consent screen:
   - User type: **External** → Create
   - App name: `DIGITAL FLOW`, support email: un email, developer email: un email
   - Scopes: `openid`, `email`, `https://www.googleapis.com/auth/gmail.metadata`
   - Test users: `nithinadith2244@gmail.com`, `nithinadithss@gmail.com`
   - Save. Publishing status **Testing**-laye vechu.
4. APIs & Services → Credentials → Create Credentials → OAuth client ID:
   - Application type: **Web application**, Name: `DIGITAL FLOW Web`
   - Authorized JavaScript origin: `http://localhost:3000`
   - Authorized redirect URI (exact):
     `http://localhost:3000/api/integrations/gmail/callback`
   - Create → JSON download pannu (illa Client ID + Secret copy pannu).
5. DIGITAL FLOW folder-la:
   ```bash
   npm run setup:gmail -- path/to/downloaded-client-secret.json
   # illa JSON illama: npm run setup:gmail  (ID + Secret paste pannu)
   npm run dev
   ```
6. http://localhost:3000 → login → **Integrations → Connect Gmail** →
   un Gmail choose panni Allow → **Sync now**.
   Real email metadata (From/To/Subject/Date) events-aa Timeline + Graph-la varum.
   Email body fetch/store pannaadhu (metadata scope mattum).

## Notes
- `.env.local`-la secret irukum; GitHub-la commit pannaadha (gitignore-la iruku).
- Testing mode refresh token 7 days-la expire aagalam; appo marupadiyum Connect Gmail click panna podhum.
- Production domain vandha, andha domain-oda redirect URI-yum Console-la add panni
  `GOOGLE_REDIRECT_URI`-a maathanum.
