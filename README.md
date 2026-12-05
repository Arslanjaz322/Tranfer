# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with
- TanStack Start
- TypeScript
- 
- React
- Tailwind CSS

## Backend
- **Login:** Firebase Authentication (Google + email/password).
- **Google Drive:** records are saved to each user's own Drive through the Firebase Google sign-in (`GOOGLE-DRIVE-SETUP.md`).
- **Database:** Cloudflare D1 (`migrations/0001_init.sql`).
- **Hosting:** Cloudflare Workers, deployed from GitHub.

Start with **[SETUP-GUIDE.md](./SETUP-GUIDE.md)**. Short references: [FIREBASE-SETUP.md](./FIREBASE-SETUP.md), [DEPLOY-CLOUDFLARE.md](./DEPLOY-CLOUDFLARE.md).

