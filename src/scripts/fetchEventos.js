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

function parseJson(val, fallback = []) {
  if (!val) return fallback;
  if (typeof val === "object") return val;
  try {
    const parsed = JSON.parse(val);
    return parsed ?? fallback;
  } catch {
    return fallback;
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

  console.log(`[fetchEventos] Conectando directamente a MySQL remoto (${host}:${port}/${database})...`);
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
      SELECT * FROM eventos ORDER BY es_pasado ASC, updated_at DESC
    `);

    return rows.map((row) => {
      const schemaData = parseJson(row.schema_data, {});
      const extraData = parseJson(row.extra_data, {});
      return {
        ...extraData,
        ...schemaData,
        id: row.id,
        nombreEvento: row.nombre_evento,
        fechaEvento: row.fecha_evento || "",
        lugarEvento: row.lugar_evento || "",
        aperturaPuertas: row.apertura_puertas || "",
        comienzoShow: row.comienzo_show || "",
        descripcionEvento: row.descripcion_evento || "",
        seoDescription: row.seo_description || "",
        keywords: row.keywords || "",
        bloquesContenido: parseJson(row.bloques_contenido, []),
        fechasFunciones: parseJson(row.fechas_funciones, []),
        artistas: parseJson(row.artistas, []),
        imagenBanner: row.imagen_banner || "",
        imagenPR: row.imagen_pr || "",
        flyerEvento: row.flyer_evento || "",
        imagenTicketera: row.imagen_ticketera || "",
        ventaEntradas: row.venta_entradas || "",
        imagenDespuesDescripcion: row.imagen_despues_descripcion || "",
        videoDespuesDescripcion: row.video_despues_descripcion || "",
        videosAdicionales: parseJson(row.videos_adicionales, []),
        patrocinadores: parseJson(row.patrocinadores, []),
        preguntas: parseJson(row.preguntas, []),
        restriccionesEdad: row.restricciones_edad || "",
        logisticaHigienicos: row.logistica_higienicos || "",
        esPasado: Boolean(row.es_pasado),
        oculto: Boolean(row.oculto),
        status: row.status || "publicado",
        createdAt: row.created_at,
        updatedAt: row.updated_at
      };
    });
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
      console.log(`[fetchEventos] Intento ${i + 1} falló: ${error.message}. Reintentando en 3s...`);
      if (i === retries - 1) throw error;
      await new Promise(res => setTimeout(res, 3000));
    }
  }
}

try {
  // En GitHub Actions (CI), los datos ya vienen sincronizados desde GoDaddy vía trigger-deploy.php
  if ((process.env.CI || process.env.GITHUB_ACTIONS) && fs.existsSync("./src/data/eventos.json")) {
    const existing = JSON.parse(fs.readFileSync("./src/data/eventos.json", "utf-8"));
    console.log(`✅ [fetchEventos] Usando src/data/eventos.json sincronizado desde GoDaddy (${existing.length} eventos).`);
    process.exit(0);
  }

  let eventos = null;

  // Prioridad 1: Conexión directa a MySQL Remoto
  if (process.env.DB_HOST && process.env.DB_USER && process.env.DB_PASS && process.env.DB_NAME) {
    try {
      eventos = await fetchFromMySQL();
      console.log(`✅ Eventos obtenidos directamente desde MySQL (${eventos.length} eventos).`);
    } catch (mysqlErr) {
      console.warn(`⚠️ [fetchEventos] MySQL falló (${mysqlErr.message}). Intentando HTTP...`);
      eventos = null;
    }
  }

  // Prioridad 2: Consulta HTTP a la API PHP
  if (!eventos) {
    const authKey = process.env.BACKEND_AUTH_KEY || process.env.PUBLIC_BACKEND_AUTH_KEY || '';
    const url = "https://api.indus3pro.com/eventos/get-eventos.php?t=" + Date.now();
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
      console.log("[fetchEventos] Petición directa bloqueada (" + fetchErr.message + "). Intentando con Playwright Chromium...");
      try {
        json = await fetchWithPlaywright(url, authKey);
      } catch (pwErr) {
        console.warn("⚠️ [fetchEventos] Playwright tampoco pudo conectar:", pwErr.message);
        throw fetchErr;
      }
    }

    if (!json || !Array.isArray(json.data)) {
      throw new Error("Respuesta inválida o sin datos: " + JSON.stringify(json));
    }
    eventos = json.data;
    console.log(`✅ Eventos guardados correctamente desde GoDaddy HTTP (${eventos.length} eventos).`);
  }

  fs.writeFileSync("./src/data/eventos.json", JSON.stringify(eventos, null, 2));

} catch (error) {
  console.warn("⚠️ No se pudo actualizar eventos desde GoDaddy:", error.message || error);
  if (fs.existsSync("./src/data/eventos.json")) {
    console.log("ℹ️ Usando archivo de respaldo local existente (src/data/eventos.json). Continuando build...");
  } else {
    console.error("❌ Fallo crítico: no hay datos de eventos ni archivo de respaldo.");
    process.exit(1);
  }
}
