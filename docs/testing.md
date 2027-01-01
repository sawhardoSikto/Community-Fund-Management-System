# Live-e jawar age kivabe test korben

## 1. Local-e feature check korun

Development-er jonno alada PostgreSQL database ar dummy account use korun. Frontend-er `NEXT_PUBLIC_API_URL` local API-te point korche kina ar API-r `DB_HOST` o `DB_NAME` kon database select korche, duita-i check korun. Localhost-e frontend khulleo API live-e point korte pare.

Member ar super admin-er jonno duita alada browser profile use korun. Ei app-e eki browser profile-er tab-gulo login share kore. Ekta normal window ar ekta incognito window diyeo duita account test korte parben.

| Ki test korben | Ki howa uchit |
| --- | --- |
| Member, president, accountant, secretary diye bell khulun | Nijer notification pora jabe. Delete button thakbe na. |
| Oi role-gulo diye admin-er notification delete API test korun | Server `403` debe. Message thakbe. |
| Super admin dashboard-er notification tab theke ekta message muchhun | Shudhu oi recipient-er oi message-ta chole jabe. |
| Super admin diye clear-all age cancel korun, tarpor confirm korun | Cancel korle shob thakbe. Confirm korle purono notification jabe. Vote, payment ar project thakbe. |
| Ek account diye vote din, onno account-e dashboard khola rakhun | Pray 10 second-er moddhe voter count update hobe. Vote chola obosthay candidate-er vote count dekhabe na. |

## 2. Automated test ar build chalan

Project root theke command-gulo chalan. Duita folder-e dependencies install thaka lagbe. Eikhane `58447` example port. Apnar **alada local test PostgreSQL server** je port-e cholche sheta din. Test user-er database create korar permission lagbe. Password lagle `TEST_DB_PASSWORD` environment variable use korun.

```sh
cd ushaan-api
npm test -- --runInBand
TEST_DB_PORT=58447 TEST_DB_USER=postgres npm run test:e2e -- --runInBand
npm run build

cd ../ushaan-frontend
npm run lint
npm run build
```

`TEST_DB_PORT` na dile portal-er database test-gulo **skip** hoy. [Portal test suite](../ushaan-api/test/portal.e2e-spec.ts) local PostgreSQL-e protibar notun test database banay, dummy user diye API check kore ar sheshe oi database delete kore. Ei test browser-er layout check kore na.

## 3. Code review ar staging

Team-e usually pull request khulle CI automatic lint, test ar build chalay. Ei repo-te ekhon [API keep-warm workflow](../.github/workflows/keep-api-warm.yml) ache. Eta API-r health check kore. Test suite chalate alada CI workflow lagbe.

Staging holo live-er moto alada ekta site. Otar frontend, API, database ar test account alada rakhun. Email ba payment integration thakle test mode use korun. Staging-e [database migration](deployment.md) age chaliye dekhun. Tarpor mobile ar desktop-e upor-er checklist follow korun.

## 4. Production-e choto smoke test korun

Deploy-er age database backup ar ager working version-e ferar plan rakhun. Deploy-er por `/health`, login, dashboard ar notification list thikmoto load hoy kina check korun. Error log dekhun. Real member-er notification clear, test vote ba dummy payment-er moto kaj local ba staging-e korun.
