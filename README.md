This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Logging meals from Claude (MCP)

`/api/mcp/[secret]` is an MCP server that lets Claude log restaurant meals by chat, as another way in next to the Add Meal form. Its tools: `search_restaurant`, `log_meal`, `list_recent_meals` and `delete_meal`. Meals are saved through the same `createMeal()` helper as the form, so they get the same pin, restaurant and item rows.

Claude is told to log only once the location is unambiguous, and to ask which one when several could match. For a restaurant Google Maps doesn't list, Claude can find its address on the web, confirm it with you, and log it by `restaurant_name` + `address`; the pin is placed by looking up that address (or from `lat`/`lng` if given).

Setup:

1. In Vercel, add these environment variables and redeploy:
   - `MCP_SECRET`: a long random string, at least 16 characters. It's the only credential, so treat the connector URL like a password.
   - `GOOGLE_PLACES_SERVER_KEY` (recommended): a Google API key with Places API (New) enabled and no HTTP-referrer restriction. Without it, the server falls back to `NEXT_PUBLIC_GOOGLE_PLACES_API_KEY`, which Google refuses from a server if that key is restricted to the site's referrers.
2. In Claude: Settings → Connectors → Add custom connector, with the URL `https://<your-site>/api/mcp/<MCP_SECRET>`.

If `MCP_SECRET` isn't set, the endpoint returns 404.
