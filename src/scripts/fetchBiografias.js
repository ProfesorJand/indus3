import fs from "fs";
import path from "path";
import dns from "dns";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, "utf-8").split('\n').forEach(line => {
    const [key, ...value] = line.split('=');
    if (key && value.length > 0) process.env[key.trim()] = value.join('=').trim().replace(/^["']|["']$/g, '');
  });
}

// Forzar IPv4 para evitar timeouts en GitHub Actions
dns.setDefaultResultOrder("ipv4first");

function parseJsonArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// 1. Consulta directa a MySQL Remoto (salta Imunify360/HTTP completamente)
async function fetchFromMySQL() {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASS;
  const database = process.env.DB_NAME;
  const port = Number(process.env.DB_PORT || 3306);

  if (!host || !user || !password || !database) {
    return null;
  }

  console.log(`[fetchBiografias] Conectando directamente a MySQL remoto (${host}:${port}/${database})...`);
  const mysql = await import("mysql2/promise");
  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    dateStrings: true,
    charset: "utf8mb4",
    connectTimeout: 15000
  });

  try {
    const [rows] = await connection.query(`
      SELECT * FROM biografias ORDER BY updated_at DESC, name ASC
    `);

    return rows.map((row) => ({
      id: row.id,
      type: row.type || "artista",
      name: row.name,
      realName: row.real_name || "",
      jobTitle: row.job_title || "Artista Musical",
      seoTitle: row.seo_title || "",
      seoDescription: row.seo_description || "",
      description: parseJsonArray(row.description),
      squareImg: row.square_img || "",
      bannerImg: row.banner_img || "",
      foundingLocation: row.founding_location || "",
      foundingDate: row.founding_date || "",
      genre: parseJsonArray(row.genre),
      members: parseJsonArray(row.members),
      awards: parseJsonArray(row.awards),
      idSpotify: row.id_spotify || "",
      showSpotify: Boolean(row.show_spotify),
      cancionesMasEscuchadas: parseJsonArray(row.canciones_mas_escuchadas),
      instagramReelId: row.instagram_reel_id || "",
      instagramReelVideo: row.instagram_reel_video || "",
      videoOrientation: row.video_orientation || "vertical",
      videoPoster: row.video_poster || "",
      gallery: parseJsonArray(row.gallery),
      faqs: parseJsonArray(row.faqs),
      relatedEventUrl: row.related_event_url || "",
      relatedEventName: row.related_event_name || "",
      status: row.status || "publicado",
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  } finally {
    await connection.end();
  }
}

async function fetchWithPlaywright(url, authKey) {
  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext({
        extraHTTPHeaders: { 'Authorization': `Bearer ${authKey}` }
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      const body = await page.textContent('body');
      const json = JSON.parse(body);
      return json;
    } finally {
      await browser.close();
    }
  } catch (err) {
    throw new Error("Playwright fallback falló: " + err.message);
  }
}

async function fetchWithRetry(url, options, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, options);
      const text = await res.text();

      if (!res.ok) {
        throw new Error(`HTTP Error: ${res.status} - ${text.slice(0, 150)}`);
      }

      try {
        const json = JSON.parse(text);
        return json;
      } catch (err) {
        throw new Error(`El servidor no devolvió un JSON válido. Respuesta: ${text.slice(0, 200)}`);
      }
    } catch (error) {
      console.log(`[fetchBiografias] Intento ${i + 1} falló: ${error.message}. Reintentando en 3s...`);
      if (i === retries - 1) throw error;
      await new Promise(res => setTimeout(res, 3000));
    }
  }
}

try {
  // En GitHub Actions (CI), los datos ya vienen sincronizados desde GoDaddy vía trigger-deploy.php
  if ((process.env.CI || process.env.GITHUB_ACTIONS) && fs.existsSync("./src/data/biografias.json")) {
    const existing = JSON.parse(fs.readFileSync("./src/data/biografias.json", "utf-8"));
    console.log(`✅ [fetchBiografias] Usando src/data/biografias.json sincronizado desde GoDaddy (${existing.length} biografías).`);
    process.exit(0);
  }

  let bios = null;

  // Prioridad 1: Conexión directa a MySQL Remoto (recomendado en GitHub Actions)
  if (process.env.DB_HOST && process.env.DB_USER && process.env.DB_PASS && process.env.DB_NAME) {
    try {
      bios = await fetchFromMySQL();
      console.log(`✅ Biografías obtenidas directamente desde MySQL (${bios.length} biografías).`);
    } catch (mysqlErr) {
      // Si la tabla aún no fue creada en MySQL, informar claramente
      console.warn(`⚠️ [fetchBiografias] MySQL falló (${mysqlErr.message}). Intentando HTTP...`);
      bios = null;
    }
  }

  // Prioridad 2: Consulta HTTP a la API PHP (ej. desarrollo local o antes de crear la tabla)
  if (!bios) {
    const authKey = process.env.BACKEND_AUTH_KEY || process.env.PUBLIC_BACKEND_AUTH_KEY || '';
    const url = "https://api.indus3pro.com/biografias/get-biografias.php?t=" + Date.now();
    let json = null;

    try {
      json = await fetchWithRetry(url, {
        headers: {
          "Authorization": `Bearer ${authKey}`,
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        }
      });
    } catch (fetchErr) {
      console.log("[fetchBiografias] Petición directa bloqueada (" + fetchErr.message + "). Intentando con Playwright Chromium...");
      try {
        json = await fetchWithPlaywright(url, authKey);
      } catch (pwErr) {
        console.warn("⚠️ [fetchBiografias] Playwright tampoco pudo conectar:", pwErr.message);
        throw fetchErr;
      }
    }

    if (!json || !Array.isArray(json.data)) {
      throw new Error("Respuesta inválida o sin datos: " + JSON.stringify(json));
    }
    bios = json.data;
    console.log(`✅ Biografías guardadas correctamente desde GoDaddy HTTP (${bios.length} biografías).`);
  }

  fs.writeFileSync("./src/data/biografias.json", JSON.stringify(bios, null, 2));

} catch (error) {
  console.warn("⚠️ No se pudo actualizar biografías desde GoDaddy:", error.message || error);
  if (fs.existsSync("./src/data/biografias.json")) {
    console.log("ℹ️ Usando archivo de respaldo local existente (src/data/biografias.json). Continuando build...");
  } else {
    console.error("❌ Fallo crítico: no hay datos de biografías ni archivo de respaldo.");
    process.exit(1);
  }
}
