const http = require("http");
const url = require("url");
const fs = require("fs");
const path = require("path");

const DATA_PATH = path.join(__dirname, "places.json");
const { places } = JSON.parse(fs.readFileSync(DATA_PATH, "utf-8"));

const PORT = process.env.PORT || 3000;

function send(res, statusCode, data) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(data, null, 2));
}

function success(res, results, appliedFilters) {
  send(res, 200, {
    status: "success",
    total_results: results.length,
    applied_filters: appliedFilters,
    data: results,
  });
}

function error(res, statusCode, message) {
  send(res, statusCode, { status: "error", message });
}

function filterPlaces(query) {
  let results = [...places];
  const applied = {};

  if (query.city) {
    applied.city = query.city;
    results = results.filter((p) => p.city.toLowerCase() === query.city.toLowerCase());
  }
  if (query.region) {
    applied.region = query.region;
    results = results.filter((p) => p.region.toLowerCase() === query.region.toLowerCase());
  }
  if (query.category) {
    applied.category = query.category;
    results = results.filter((p) => p.category.toLowerCase() === query.category.toLowerCase());
  }
  if (query.entry_fee) {
    applied.entry_fee = query.entry_fee;
    results = results.filter((p) => p.entry_fee.toLowerCase() === query.entry_fee.toLowerCase());
  }
  if (query.best_time) {
    applied.best_time = query.best_time;
    results = results.filter((p) => p.best_time.toLowerCase() === query.best_time.toLowerCase());
  }
  if (query.vibe) {
    applied.vibe = query.vibe;
    results = results.filter((p) => p.vibe.some((v) => v.toLowerCase() === query.vibe.toLowerCase()));
  }
  if (query.tag) {
    applied.tag = query.tag;
    results = results.filter((p) => p.tags.some((t) => t.toLowerCase() === query.tag.toLowerCase()));
  }
  if (query.rating_min) {
    const min = parseFloat(query.rating_min);
    if (!isNaN(min)) {
      applied.rating_min = min;
      results = results.filter((p) => p.rating >= min);
    }
  }
  if (query.search) {
    applied.search = query.search;
    const keyword = query.search.toLowerCase();
    results = results.filter(
      (p) =>
        p.name.toLowerCase().includes(keyword) ||
        p.description.toLowerCase().includes(keyword) ||
        p.tags.some((t) => t.toLowerCase().includes(keyword)) ||
        p.vibe.some((v) => v.toLowerCase().includes(keyword))
    );
  }
  if (query.sort) {
    applied.sort = query.sort;
    switch (query.sort) {
      case "rating_asc": results.sort((a, b) => a.rating - b.rating); break;
      case "rating_desc": results.sort((a, b) => b.rating - a.rating); break;
      case "name_asc": results.sort((a, b) => a.name.localeCompare(b.name)); break;
      case "name_desc": results.sort((a, b) => b.name.localeCompare(a.name)); break;
    }
  }
  if (query.limit) {
    const lim = parseInt(query.limit);
    if (!isNaN(lim) && lim > 0) {
      applied.limit = lim;
      results = results.slice(0, lim);
    }
  }

  return { results, applied };
}

function router(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" });
    return res.end();
  }

  if (req.method !== "GET") {
    return error(res, 405, "Only GET requests are supported.");
  }

  const parsed = url.parse(req.url, true);

  // Normalize: strip trailing slash but keep root "/" intact
  let pathname = parsed.pathname;
  if (pathname !== "/" && pathname.endsWith("/")) {
    pathname = pathname.slice(0, -1);
  }

  const query = parsed.query;

  // GET /
  if (pathname === "/") {
    return send(res, 200, {
      name: "Maharashtra Hangout Places API",
      version: "1.0.0",
      total_places: places.length,
      endpoints: {
        "GET /": "API documentation (this page)",
        "GET /places": "Return all places — supports query parameters",
        "GET /places/:id": "Return a single place by its numeric ID",
        "GET /places/cities": "List of all available cities",
        "GET /places/categories": "List of all available categories",
        "GET /places/regions": "List of all available regions",
      },
      query_parameters: {
        city: "?city=Mumbai",
        region: "?region=Konkan",
        category: "?category=beach",
        entry_fee: "?entry_fee=free  (free or paid)",
        best_time: "?best_time=monsoon  (morning | evening | monsoon | winter | summer | anytime)",
        vibe: "?vibe=adventurous",
        tag: "?tag=trekking",
        rating_min: "?rating_min=4.5",
        search: "?search=waterfall",
        sort: "?sort=rating_desc  (rating_asc | rating_desc | name_asc | name_desc)",
        limit: "?limit=5",
      },
      example_urls: [
        "/places?city=Mumbai",
        "/places?category=beach&entry_fee=free",
        "/places?region=Konkan&best_time=evening",
        "/places?vibe=adventurous&sort=rating_desc",
        "/places?rating_min=4.5&limit=5",
        "/places?search=waterfall",
        "/places?tag=trekking&sort=rating_desc",
        "/places/1",
        "/places/cities",
        "/places/categories",
        "/places/regions",
      ],
    });
  }

  // GET /places/cities
  if (pathname === "/places/cities") {
    const cities = [...new Set(places.map((p) => p.city))].sort();
    return send(res, 200, { status: "success", total: cities.length, cities });
  }

  // GET /places/categories
  if (pathname === "/places/categories") {
    const categories = [...new Set(places.map((p) => p.category))].sort();
    return send(res, 200, { status: "success", total: categories.length, categories });
  }

  // GET /places/regions
  if (pathname === "/places/regions") {
    const regions = [...new Set(places.map((p) => p.region))].sort();
    return send(res, 200, { status: "success", total: regions.length, regions });
  }

  // GET /places/:id
  const singleMatch = pathname.match(/^\/places\/(\d+)$/);
  if (singleMatch) {
    const id = parseInt(singleMatch[1]);
    const place = places.find((p) => p.id === id);
    if (!place) return error(res, 404, `No place found with id ${id}.`);
    return send(res, 200, { status: "success", data: place });
  }

  // GET /places
  if (pathname === "/places") {
    const { results, applied } = filterPlaces(query);
    if (results.length === 0) {
      return send(res, 200, {
        status: "success",
        total_results: 0,
        applied_filters: applied,
        message: "No places matched your query. Try different filters.",
        data: [],
      });
    }
    return success(res, results, applied);
  }

  // 404
  return error(res, 404, `Route '${pathname}' not found. Visit GET / for API documentation.`);
}

const server = http.createServer(router);
server.listen(PORT, () => {
  console.log(`\n Maharashtra Hangout Places API running on port ${PORT}`);
  console.log(` Docs: http://localhost:${PORT}/`);
  console.log(` Places: http://localhost:${PORT}/places\n`);
});