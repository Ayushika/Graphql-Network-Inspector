console.log("devtools.js loaded ✅");

chrome.devtools.panels.create("GraphQL", "", "panel.html", function (panel) {
  console.log("Panel ready ✅");
});

chrome.devtools.network.onRequestFinished.addListener(function (request) {
  const method = request.request.method;
  const postData = request.request.postData;

  if (method !== "POST" || !postData || !postData.text) return;

  try {
    const body = JSON.parse(postData.text);
    if (!body.query) return;

    // Capture request headers
    const headers = request.request.headers || [];

    // Chrome sometimes strips the cookie header from HAR headers.
    // If it's missing, synthesise it from request.request.cookies.
    const hasCookieHeader = headers.some(
      (h) => h.name.toLowerCase() === "cookie"
    );
    if (!hasCookieHeader) {
      const cookies = request.request.cookies || [];
      if (cookies.length > 0) {
        const cookieStr = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
        headers.push({ name: "cookie", value: cookieStr });
      }
    }

    request.getContent(function (responseText) {
      let response = null;
      try {
        response = JSON.parse(responseText);
      } catch (e) {}

      chrome.runtime.sendMessage({
        type: "GRAPHQL_REQUEST",
        payload: {
          url: request.request.url,
          operationName: body.operationName || "anonymous",
          query: body.query,
          variables: body.variables || {},
          headers: headers,
          response: response,
          duration: Math.round(request.time),
          timestamp: Date.now(),
        },
      });
    });
  } catch (e) {}
});
