// GMK portrégeneráló – Cloudflare Worker
// A böngészőből érkező képet továbbküldi a Gemini (Nano Banana) képmodellnek,
// és a választ változatlanul visszaadja (a böngésző bontja ki). A Worker nem
// parse-olja a nagy képadatot, így belefér az ingyenes csomag CPU-korlátjába. Az API-kulcs csak itt, a Worker titkos
// változójában van, a weboldalon nincs.
//
// Változók (Cloudflare → Worker → Settings → Variables and Secrets):
//   GEMINI_API_KEY   (Secret)  Google AI Studio kulcs
//   PASSWORD         (Secret)  az eszköz jelszava
//   MODEL            (Text, opcionális) alapértelmezés: gemini-2.5-flash-image
//   ALLOWED_ORIGINS  (Text, opcionális) vesszővel elválasztva;
//                    alapértelmezés: https://gerilla2027.douplademo.com

const DEFAULT_MODEL = "gemini-2.5-flash-image";
const DEFAULT_ORIGINS = "https://gerilla2027.douplademo.com";
const MAX_INPUT_BYTES = 6 * 1024 * 1024; // base64 hossz felső korlát

const COMMON =
  "Edit this photo into a professional corporate studio portrait of the SAME person. " +
  "Keep the face, facial features, face shape, hairstyle, hair length, hair color, skin tone, age, " +
  "expression, facial hair and glasses exactly as in the photo, so the person stays fully recognizable. " +
  "Do not beautify, slim, de-age or retouch the face; keep natural skin texture. ";

const OUTFIT = {
  ferfi:
    "Dress him in a well-tailored dark charcoal suit jacket over a crisp plain white collared shirt, " +
    "top button open, no tie, no pocket square, no logos. ",
  no:
    "Dress her in a well-tailored black blazer over a plain white blouse with a simple open neckline, " +
    "no jewelry except small studs if already present, no logos. ",
};

const FRAMING =
  "Framing: vertical 4:5 head-and-shoulders portrait, from a little above the top of the head down to mid-chest, " +
  "person centered, facing the camera with shoulders turned very slightly, relaxed friendly expression kept from the original. " +
  "Background: plain seamless light grey studio backdrop (#c8c8c8), evenly lit, no gradient, no vignette, no props, no text, no watermark. " +
  "Lighting: soft, even corporate studio key light with gentle fill, clean edges around hair and shoulders. " +
  "Photorealistic, sharp focus, natural colors, high-end corporate headshot photography.";

function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map((s) => s.trim());
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-GMK-Password, X-GMK-Gender, X-GMK-Note, X-GMK-Mime, X-GMK-Check",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);
    const h = (n) => request.headers.get(n) || "";

    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map(s=>s.trim());
    if (!allowed.includes(origin)) return json({error:"Nem engedélyezett eredet."},403,cors);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "Csak POST kérés megengedett." }, 405, cors);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (env.LOGIN_LIMITER && !(await env.LOGIN_LIMITER.limit({key:ip})).success)
      return json({error:"Túl sok kérés. Próbáld később."},429,cors);
    if (!env.PASSWORD || !safeEqual(h("X-GMK-Password"), env.PASSWORD)) {
      return json({ error: "Hibás jelszó." }, 401, cors);
    }
    if (h("X-GMK-Check")) return json({ ok: true }, 200, cors);
    if (!env.GEMINI_API_KEY) return json({ error: "Hiányzik a GEMINI_API_KEY a Workerből." }, 500, cors);

    const gender = h("X-GMK-Gender");
    if (gender !== "ferfi" && gender !== "no") return json({ error: "Válaszd ki: férfi vagy nő." }, 400, cors);
    const mime = ["image/jpeg", "image/png", "image/webp"].includes(h("X-GMK-Mime")) ? h("X-GMK-Mime") : "image/jpeg";
    let note = "";
    try { note = decodeURIComponent(h("X-GMK-Note")).slice(0, 200).replace(/[\r\n]+/g, " "); } catch {}

    // A törzs a nyers base64 kép. Nem parse-oljuk, csak ellenőrizzük, hogy nem tör-e ki a JSON-ból.
    const length = Number(h("Content-Length"));
    if (length > MAX_INPUT_BYTES) return json({error:"Túl nagy kép."},413,cors);
    const reader = request.body?.getReader();
    if (!reader) return json({error:"Hiányzó kép."},400,cors);
    const chunks = []; let size = 0;
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_INPUT_BYTES) { await reader.cancel(); return json({error:"Túl nagy kép."},413,cors); }
      chunks.push(value);
    }
    const decoder = new TextDecoder(); let image = "";
    for (const chunk of chunks) image += decoder.decode(chunk,{stream:true});
    image += decoder.decode();
    if (!image || image.length > MAX_INPUT_BYTES || image.indexOf('"') !== -1 || image.indexOf("\\") !== -1) {
      return json({ error: "Hiányzó vagy túl nagy kép." }, 400, cors);
    }

    if (mime !== "image/jpeg" || !image.startsWith("/9j/") || image.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image))
      return json({error:"Érvénytelen JPEG képadat."},400,cors);
    if (env.GENERATION_LIMITER && !(await env.GENERATION_LIMITER.limit({key:"gmk-global"})).success)
      return json({error:"A generálási sebességkorlát elérve."},429,cors);
    const prompt = COMMON + OUTFIT[gender] + FRAMING + (note ? " Additional instruction from the editor: " + note : "");
    const model = env.MODEL || DEFAULT_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const payload =
      '{"contents":[{"role":"user","parts":[{"inline_data":{"mime_type":"' + mime + '","data":"' + image + '"}},' +
      '{"text":' + JSON.stringify(prompt) + "}]}]," +
      '"generationConfig":{"responseModalities":["IMAGE"],"imageConfig":{"aspectRatio":"4:5"}}}';

    let gRes;
    try { gRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: payload,
      signal: AbortSignal.timeout(75000),
    }); } catch { return json({error:"A képgeneráló szolgáltatás nem válaszol."},504,cors); }
    if (!gRes.ok) return json({error:"A képgenerálás sikertelen. Próbáld később."},gRes.status===429?429:502,cors);

    // A Gemini válaszát változatlanul továbbadjuk; a böngésző veszi ki belőle a képet.
    return new Response(gRes.body, {
      status: gRes.status,
      headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "X-GMK-Model": model },
    });
  },
};
