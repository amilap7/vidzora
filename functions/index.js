
export async function onRequestGet(context) {
  const url = new URL(context.request.url);

  // Show the welcome page only at the main website URL.
  url.pathname = "/welcome";

  return context.env.ASSETS.fetch(url);
}
