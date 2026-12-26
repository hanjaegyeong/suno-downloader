// www.suno-down.com → suno-down.com
export default {
  fetch(request) {
    const url = new URL(request.url);
    return new Response(null, {
      status: 301,
      headers: { Location: `https://suno-down.com${url.pathname}${url.search}` },
    });
  },
};
