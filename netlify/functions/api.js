/**
 * Netlify Edge-Speed Proxy
 * Zero-Dependency: No 'axios' or 'node_modules' needed.
 */
exports.handler = async (event) => {
  const { queryStringParameters } = event;
  const endpoint = queryStringParameters.endpoint;
  
  if (!endpoint) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing endpoint' }) };
  }

  try {
    // Reconstruct the YTS URL
    const ytsUrl = new URL(`https://yts.mx/api/v2/${endpoint}`);
    for (const [key, value] of Object.entries(queryStringParameters)) {
      if (key !== 'endpoint') ytsUrl.searchParams.append(key, value);
    }

    const response = await fetch(ytsUrl.toString());
    const data = await response.json();

    return {
      statusCode: 200,
      headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" },
      body: JSON.stringify(data)
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Proxy failed', details: error.message })
    };
  }
};
