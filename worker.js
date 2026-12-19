// Cloudflare Worker entry for Ragdoll Lab.
// Serves the prebuilt static site from the assets binding.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
