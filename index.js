
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Show Welcome Page only at the main website URL
    if (url.pathname === "/") {
      const welcomeUrl = new URL("/welcome.html", request.url);

      return env.ASSETS.fetch(
        new Request(welcomeUrl, request)
      );
    }

    // Keep all existing pages and files working
    return env.ASSETS.fetch(request);
  }
};
