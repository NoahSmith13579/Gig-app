# Gig App

A full-stack web app for tracking the income, costs, and hours behind side projects, so you can see what each one really earns.

**[Try the live demo](https://noahsmith13579.github.io/Gig-app/)**. No account is needed: guest projects are saved in your browser.

![Project page with cost and revenue tables beside an overview of profit, hours, profit per hour, and return on investment](docs/images/project-light.png)

## Features

- **Project ledgers:** record costs, revenues, and days worked for each project.
- **Automatic totals:** see profit, hours worked, profit per hour, and return on investment.
- **Guest mode or Google login:** start right away with browser storage, or log in to save projects to a database.
- **Light and dark themes:** the choice is remembered and applied before the first paint, so the page doesn't flash.
- **Responsive layout:** works on desktop and mobile.

| Projects | Dark theme | Mobile |
| :---: | :---: | :---: |
| <img src="docs/images/projects-light.png" alt="Projects page showing a card for each project" width="380"> | <img src="docs/images/project-dark.png" alt="Project page in the dark theme" width="300"> | <img src="docs/images/mobile.png" alt="Projects page on a phone-sized screen" width="140"> |

## Tech stack

| Area | Technologies |
| --- | --- |
| Front end | React 18, TypeScript, React Router, Context and `useReducer` |
| Back end | Node.js, Express, JavaScript |
| Database | MongoDB Atlas |
| Authentication | Google OAuth 2.0, JSON Web Tokens |
| Testing | Jest, Node test runner, Supertest |
| CI and hosting | GitHub Actions, GitHub Pages (front end) |

## Architecture

```mermaid
flowchart TB
    subgraph browser["Browser: React and TypeScript (time-ui)"]
        pages["Pages and components"]
        state["Contexts and project reducer"]
        service["Project service"]
        request["Request helper"]
        pages <--> state
        pages --> service
        state --> service
        service --> request
    end

    subgraph api["REST API: Node.js and Express (time-api)"]
        auth["Token check and rate limits"]
        routes["Project routes and validation"]
        data["Data access, scoped to owner"]
        login["Login route"]
        auth --> routes --> data
    end

    storage[("Browser local storage")]
    mongo[("MongoDB Atlas")]
    google["Google OAuth"]

    request -->|"Guest"| storage
    request -->|"Logged in"| auth
    state -->|"Google access token"| login
    login -->|"Verify token"| google
    data --> mongo
```

Guest and logged-in users share the same UI code. The request helper decides whether a project request goes to local storage or the API, so pages don't need to know which one is in use.

### Logging in

```mermaid
sequenceDiagram
    actor User
    participant UI as React app
    participant Google
    participant API as Express API
    User->>UI: Log in
    UI->>Google: Request access
    Google-->>UI: Access token
    UI->>API: Send access token
    API->>Google: Verify token
    Google-->>API: User ID, email, and intended app
    API-->>UI: Signed session token (30 minutes)
    UI->>API: Project requests with session token
```

## Engineering highlights

- **Private by default:** every project query includes the owner's ID. Another user's project returns the same 404 as a missing one, so responses don't reveal which IDs exist.
- **Verified logins:** the API checks that each Google token was issued for this app, then signs its own token. Renewing never extends a session past 30 minutes from login.
- **Validated input:** the API checks incoming project data and drops unexpected fields.
- **Abuse protection:** rate limits apply per IP address for logins and per user for project requests. Only configured sites are allowed by CORS.
- **Testable API:** the database and OAuth client are passed into the app, so HTTP tests run without a network or a real database.
- **Tests before deployment:** GitHub Actions runs both test suites on each push to `master` and deploys the front end only if they pass.

## Project structure

```text
.github/workflows/   Test, build, and deploy workflow
docs/images/         README screenshots
time-api/
  src/
    app.js           Routes, authentication, and rate limits
    database.js      MongoDB queries
    validation.js    Request validation
    index.js         Configuration and startup
  test/              HTTP tests
time-ui/
  src/
    routes/          Pages
    components/      Shared UI components
    contexts/        Login, theme, and project state
    reducers/        Project state updates
    services/        Project operations
    helpers/         Requests, calculations, dates, and validation
```

## Run it locally

You need Node.js 20.19 or newer. Clone the repository first:

```sh
git clone https://github.com/NoahSmith13579/Gig-app.git
cd Gig-app
```

### Front end

Create `time-ui/.env`:

```ini
REACT_APP_API_URL_PROD=http://localhost:4001
REACT_APP_GOOGLE_OAUTH_CLIENT_ID=your-google-client-id
```

Then start it:

```sh
cd time-ui
npm ci
npm start
```

Open <http://localhost:3000/Gig-app>. Guest mode works with the placeholder client ID and without the API.

### API

The API is only needed for logged-in use. It requires a MongoDB database and a Google OAuth client ID that allows `http://localhost:3000` as an origin.

Create `time-api/.env`:

```ini
MONGO_ATLAS_CONNECTION_STRING=your-connection-string
SECRET_KEY=a-long-random-value
GOOGLE_OAUTH_CLIENT_ID=the-same-google-client-id
```

Then, in a second terminal from the repository root:

```sh
cd time-api
npm ci
npm run dev
```

<details>
<summary>Optional API settings</summary>

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | Port the API listens on | `4001` |
| `ALLOWED_ORIGINS` | Comma-separated sites that may call the API | The GitHub Pages site and `http://localhost:3000` |
| `TRUST_PROXY_HOPS` | Number of proxies in front of the API, so login limits apply per visitor | `0` |

</details>

## Tests

From the repository root, run the API tests:

```sh
cd time-api
npm test
```

And the front-end tests, also from the root:

```sh
cd time-ui
npm test -- --watchAll=false
```

The API tests cover authentication, project ownership, validation, and rate limits. The front-end tests cover project totals, date calculations, value formatting, form validation, guest storage, and authenticated requests.
