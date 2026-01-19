# Memory

AI-powered CLI chat application with persistent memory using Google Cloud Firestore and Gemini.

## Prerequisites

- Node.js 18+
- Google Cloud project with Firestore enabled
- Gemini API key

## Installation

```bash
npm install
```

## Configuration

Create a `.env` file in the root directory:

```env
GEMINI_API_KEY=your_gemini_api_key
GOOGLE_CLOUD_PROJECT_ID=your_gcp_project_id
```

## Usage

Start the CLI:

```bash
node --env-file=.env app.js
```

Enable verbose logging:

```bash
node --env-file=.env app.js --verbose
```

## Commands
A list of commands will be visible after starting the CLI.
