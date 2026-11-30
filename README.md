# Šeimos programėlė

PWA šeimai: užduotys su taškais ir prizais, bendras pirkinių sąrašas; vėliau – finansai, šventės ir išvykos.

- **Frontend:** React + Vite, talpinama GitHub Pages (`.github/workflows/deploy.yml`)
- **Backend:** Supabase (projektas `seimos-programele`, eu-central-1)
- **Saugumas:** visos teisės užtikrinamos RLS taisyklėmis duomenų bazėje (migracijos saugomos Supabase projekte)

## Rolės
- **Tėvai** – kuria užduotis ir prizus, tvirtina atliktus darbus, kviečia narius, mato finansus.
- **Vaikas** – mato savo užduotis, žymi atliktas, prašo prizų, pildo pirkinių sąrašą.

## Vystymas
```
npm install
npm run dev
```
