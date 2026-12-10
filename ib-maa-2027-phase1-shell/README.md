# IB DP Math AA (May 2027) — Interactive Revision Hub

Static, zero-build-step web application targeting **Topic 2 (Functions)** and **Topic 5 (Calculus)** for IB Diploma Mathematics: Analysis and Approaches (SL & HL, 2021 Syllabus).

## Local Development
Do **not** open `index.html` directly via `file://` (ES6 modules and `fetch()` for `drills.json` require HTTP).
- Open this folder in VS Code and run **Live Server** (`index.html`), OR
- Run `python -m http.server 8000` in this directory and visit `http://localhost:8000`.

## GitHub Pages Deployment
1. Push all files (keeping relative paths intact) to the `main` branch of a public repository.
2. Go to **Settings -> Pages -> Source: Deploy from a branch (`main`, `/ (root)`)**.
3. Wait 1–2 minutes for the green checkmark in **Actions**.
