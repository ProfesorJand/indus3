import React, { useState, useEffect } from 'react';
import { getBiografias } from '@stores/biografias';

const slugify = (text = '') =>
  String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const emptyFuncion = () => ({
  fechaISO: '',
  fechaTexto: '',
  horaApertura: '',
  horaShow: '',
  lugar: '',
  ciudad: '',
  linkEntradas: '',
  agotado: false
});

const EventForm = ({ eventToEdit = null, onSuccess }) => {
  const isEditing = Boolean(eventToEdit?.id);

  // Construir bloques iniciales desde bloquesContenido o migrar suavemente desde campos legacy
  const buildInitialBlocks = (ev) => {
    if (Array.isArray(ev?.bloquesContenido) && ev.bloquesContenido.length > 0) {
      return ev.bloquesContenido;
    }
    const blocks = [];
    if (ev?.descripcionEvento?.trim()) {
      blocks.push({ type: 'text', heading: '', text: ev.descripcionEvento.trim() });
    }
    if (ev?.imagenDespuesDescripcion?.trim()) {
      blocks.push({
        type: 'images',
        columns: '1',
        images: [{ url: ev.imagenDespuesDescripcion.trim(), alt: ev.nombreEvento || '' }]
      });
    }
    if (ev?.videoDespuesDescripcion?.trim()) {
      blocks.push({
        type: 'video',
        videoUrl: ev.videoDespuesDescripcion.trim(),
        videoOrientation: 'horizontal',
        videoPoster: ''
      });
    }
    if (blocks.length === 0) {
      blocks.push({ type: 'text', heading: '', text: '' });
    }
    return blocks;
  };

  // Construir fechasFunciones iniciales
  const buildInitialFunciones = (ev) => {
    if (Array.isArray(ev?.fechasFunciones) && ev.fechasFunciones.length > 0) {
      return ev.fechasFunciones;
    }
    if (ev && (ev.fechaEvento || ev.lugarEvento || ev.ventaEntradas || ev.schemaFechaInicioVal)) {
      return [
        {
          fechaISO: ev.schemaFechaInicioVal || '',
          fechaTexto: ev.fechaEvento || '',
          horaApertura: ev.aperturaPuertas || '',
          horaShow: ev.comienzoShow || '',
          lugar: ev.lugarEvento || '',
          ciudad: ev.schemaAddressLocality || '',
          linkEntradas: ev.ventaEntradas || '',
          agotado: ev.schemaOfferAvailability === 'SoldOut'
        }
      ];
    }
    return [emptyFuncion()];
  };

  // Normalizar patrocinadores (soporta strings legacy u objetos { name, url })
  const normalizePatrocinadores = (list) => {
    if (!Array.isArray(list)) return [];
    return list
      .map((item) => {
        if (typeof item === 'string') return { name: '', url: item };
        return { name: item?.name || '', url: item?.url || '' };
      })
      .filter((p) => p.url || p.name);
  };

  const [formData, setFormData] = useState(() => ({
    id: eventToEdit?.id || '',
    nombreEvento: eventToEdit?.nombreEvento || '',
    status: eventToEdit?.status || 'publicado',
    esPasado: Boolean(eventToEdit?.esPasado),
    restriccionesEdad: eventToEdit?.restriccionesEdad || '',
    logisticaHigienicos: eventToEdit?.logisticaHigienicos || '',
    fechasFunciones: buildInitialFunciones(eventToEdit),
    bloquesContenido: buildInitialBlocks(eventToEdit),
    artistas: Array.isArray(eventToEdit?.artistas) ? eventToEdit.artistas : [],
    artistasTitulo: eventToEdit?.artistasTitulo || 'principal', // 'principal' | 'invitado' | 'lineup'
    imagenPR: eventToEdit?.imagenPR || eventToEdit?.imagenBanner || '',
    imagenBanner: eventToEdit?.imagenBanner || eventToEdit?.imagenPR || '',
    flyerEvento: eventToEdit?.flyerEvento || '',
    sidebarVideoUrl: eventToEdit?.sidebarVideoUrl || '',
    sidebarVideoOrientation: eventToEdit?.sidebarVideoOrientation || 'vertical',
    sidebarVideoPoster: eventToEdit?.sidebarVideoPoster || '',
    sidebarInstagramReelId: eventToEdit?.sidebarInstagramReelId || '',
    imagenTicketera: eventToEdit?.imagenTicketera || '',
    patrocinadores: normalizePatrocinadores(eventToEdit?.patrocinadores),
    preguntas: Array.isArray(eventToEdit?.preguntas) ? eventToEdit.preguntas : [],
    videosAdicionales: Array.isArray(eventToEdit?.videosAdicionales) ? eventToEdit.videosAdicionales : [],
    // SEO & Schema (opcional — se auto-rellena si se deja vacío)
    seoDescription: eventToEdit?.seoDescription || '',
    keywords: eventToEdit?.keywords || '',
    schemaOfferPrice: eventToEdit?.schemaOfferPrice || '',
    schemaOfferPriceCurrency: eventToEdit?.schemaOfferPriceCurrency || 'USD',
    schemaOfferAvailability: eventToEdit?.schemaOfferAvailability || 'InStock',
    schemaEventStatus: eventToEdit?.schemaEventStatus || 'EventScheduled',
    schemaStreetAddress: eventToEdit?.schemaStreetAddress || '',
    schemaAddressLocality: eventToEdit?.schemaAddressLocality || 'Caracas',
    schemaAddressCountry: eventToEdit?.schemaAddressCountry || 'VE',
    schemaOrganizerName: eventToEdit?.schemaOrganizerName || 'Indus3',
    schemaOrganizerUrl: eventToEdit?.schemaOrganizerUrl || 'https://indus3pro.com'
  }));

  const [slugTouched, setSlugTouched] = useState(isEditing);
  const [biografias, setBiografias] = useState([]);
  const [bioSearch, setBioSearch] = useState('');
  const [showAdvancedSeo, setShowAdvancedSeo] = useState(false);
  const [showBulkFaq, setShowBulkFaq] = useState(false);
  const [bulkFaqText, setBulkFaqText] = useState('');
  const [statusMsg, setStatusMsg] = useState({ text: '', error: false });
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState('');
  const [videoProgress, setVideoProgress] = useState({});

  const getToken = () =>
    (typeof window !== 'undefined' &&
      (sessionStorage.getItem('indus3_admin_token') ||
        localStorage.getItem('indus3_admin_token'))) ||
    import.meta.env.PUBLIC_BACKEND_AUTH_KEY ||
    '';

  useEffect(() => {
    getBiografias()
      .then((data) => {
        if (Array.isArray(data)) setBiografias(data);
      })
      .catch(console.error);
  }, []);

  // Subir imagen a eventos/subir_imagen.php
  const uploadEventImage = async (file) => {
    const slug = formData.id || slugify(formData.nombreEvento) || 'general';
    const fd = new FormData();
    fd.append('image', file);
    fd.append('slug', slug);
    fd.append('name', formData.nombreEvento || slug);

    const res = await fetch('https://api.indus3pro.com/eventos/subir_imagen.php', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
      body: fd
    });
    const data = await res.json();
    if (!data.success || !data.url) {
      throw new Error(data.message || 'Error al subir imagen');
    }
    return data.url;
  };

  // Extraer miniatura del video en el segundo 3
  const extractPosterBase64 = (file, sec = 3) =>
    new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.src = URL.createObjectURL(file);
        video.muted = true;
        video.playsInline = true;
        video.onloadedmetadata = () => {
          video.currentTime = Math.min(sec, Math.max(0, (video.duration || 1) - 0.2));
        };
        video.onseeked = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 360;
            canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          } catch {
            resolve(null);
          } finally {
            URL.revokeObjectURL(video.src);
          }
        };
        video.onerror = () => {
          URL.revokeObjectURL(video.src);
          resolve(null);
        };
      } catch {
        resolve(null);
      }
    });

  // Subir video por fragmentos de 2 MB a eventos/subir_video.php
  const handleUploadBlockVideo = async (blockIdx, file) => {
    if (!file) return;
    const orientation = formData.bloquesContenido[blockIdx]?.videoOrientation || 'horizontal';
    setUploadingKey(`vid-${blockIdx}`);
    setVideoProgress((p) => ({ ...p, [blockIdx]: 0 }));
    setStatusMsg({ text: 'Subiendo video por fragmentos...', error: false });

    const posterBase64 = await extractPosterBase64(file, 3);
    const CHUNK_SIZE = 2 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
    const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    try {
      for (let i = 0; i < totalChunks; i++) {
        const chunk = file.slice(i * CHUNK_SIZE, Math.min(file.size, (i + 1) * CHUNK_SIZE));
        const fd = new FormData();
        fd.append('chunk', chunk, file.name);
        fd.append('upload_id', uploadId);
        fd.append('chunk_index', String(i));
        fd.append('total_chunks', String(totalChunks));
        fd.append('file_name', file.name);
        fd.append('orientacion', orientation);
        if (i === totalChunks - 1 && posterBase64) {
          fd.append('poster_base64', posterBase64);
        }

        const res = await fetch('https://api.indus3pro.com/eventos/subir_video.php', {
          method: 'POST',
          headers: { Authorization: `Bearer ${getToken()}` },
          body: fd
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Error en fragmento');

        setVideoProgress((p) => ({ ...p, [blockIdx]: Math.round(((i + 1) / totalChunks) * 100) }));

        if (i === totalChunks - 1 && data.url) {
          setFormData((prev) => {
            const next = [...prev.bloquesContenido];
            next[blockIdx] = {
              ...next[blockIdx],
              videoUrl: data.url,
              videoPoster: data.poster_url || next[blockIdx].videoPoster || ''
            };
            return { ...prev, bloquesContenido: next };
          });
          setStatusMsg({ text: '¡Video subido con éxito!', error: false });
        }
      }
    } catch (err) {
      setStatusMsg({ text: 'Error subiendo video: ' + err.message, error: true });
    } finally {
      setUploadingKey('');
    }
  };

  // Subir video del sidebar (debajo de Ficha del Evento) por fragmentos de 2 MB
  const handleUploadSidebarVideo = async (file) => {
    if (!file) return;
    const orientation = formData.sidebarVideoOrientation || 'vertical';
    setUploadingKey('sidebar-vid');
    setVideoProgress((p) => ({ ...p, sidebar: 0 }));
    setStatusMsg({ text: 'Subiendo video del sidebar por fragmentos...', error: false });

    const posterBase64 = await extractPosterBase64(file, 3);
    const CHUNK_SIZE = 2 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
    const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    try {
      for (let i = 0; i < totalChunks; i++) {
        const chunk = file.slice(i * CHUNK_SIZE, Math.min(file.size, (i + 1) * CHUNK_SIZE));
        const fd = new FormData();
        fd.append('chunk', chunk, file.name);
        fd.append('upload_id', uploadId);
        fd.append('chunk_index', String(i));
        fd.append('total_chunks', String(totalChunks));
        fd.append('file_name', file.name);
        fd.append('orientacion', orientation);
        if (i === totalChunks - 1 && posterBase64) {
          fd.append('poster_base64', posterBase64);
        }

        const res = await fetch('https://api.indus3pro.com/eventos/subir_video.php', {
          method: 'POST',
          headers: { Authorization: `Bearer ${getToken()}` },
          body: fd
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Error en fragmento');

        setVideoProgress((p) => ({ ...p, sidebar: Math.round(((i + 1) / totalChunks) * 100) }));

        if (i === totalChunks - 1 && data.url) {
          setFormData((prev) => ({
            ...prev,
            sidebarVideoUrl: data.url,
            sidebarVideoPoster: data.poster_url || prev.sidebarVideoPoster || ''
          }));
          setStatusMsg({ text: '¡Video del sidebar subido con éxito!', error: false });
        }
      }
    } catch (err) {
      setStatusMsg({ text: 'Error subiendo video: ' + err.message, error: true });
    } finally {
      setUploadingKey('');
    }
  };

  // Helpers de Bloques de Contenido
  const addBlock = (type) => {
    const newBlock =
      type === 'text'
        ? { type: 'text', heading: '', text: '' }
        : type === 'images'
          ? { type: 'images', columns: '2', images: [] }
          : { type: 'video', videoUrl: '', videoOrientation: 'horizontal', videoPoster: '' };
    setFormData((prev) => ({
      ...prev,
      bloquesContenido: [...prev.bloquesContenido, newBlock]
    }));
  };

  const moveBlock = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= formData.bloquesContenido.length) return;
    setFormData((prev) => {
      const next = [...prev.bloquesContenido];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, bloquesContenido: next };
    });
  };

  const removeBlock = (idx) => {
    setFormData((prev) => ({
      ...prev,
      bloquesContenido: prev.bloquesContenido.filter((_, i) => i !== idx)
    }));
  };

  const handleUploadBlockImages = async (blockIdx, files) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    setUploadingKey(`img-blk-${blockIdx}`);
    setStatusMsg({ text: `Subiendo ${list.length} imagen(es)...`, error: false });
    try {
      const uploaded = [];
      for (const f of list) {
        const url = await uploadEventImage(f);
        uploaded.push({ url, alt: `${formData.nombreEvento || 'Evento'} - Indus3` });
      }
      setFormData((prev) => {
        const next = [...prev.bloquesContenido];
        next[blockIdx] = {
          ...next[blockIdx],
          images: [...(next[blockIdx].images || []), ...uploaded]
        };
        return { ...prev, bloquesContenido: next };
      });
      setStatusMsg({ text: `${uploaded.length} imagen(es) agregadas al bloque.`, error: false });
    } catch (err) {
      setStatusMsg({ text: 'Error subiendo imágenes: ' + err.message, error: true });
    } finally {
      setUploadingKey('');
    }
  };

  // Helpers de Fechas / Funciones
  const updateFuncion = (idx, field, val) => {
    setFormData((prev) => {
      const next = [...prev.fechasFunciones];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, fechasFunciones: next };
    });
  };

  // Helpers de Artistas vinculados
  const toggleArtista = (bioId) => {
    setFormData((prev) => {
      const exists = prev.artistas.includes(bioId);
      return {
        ...prev,
        artistas: exists ? prev.artistas.filter((id) => id !== bioId) : [...prev.artistas, bioId]
      };
    });
  };

  // Pegar bloque de FAQs
  const handleParseBulkFaq = () => {
    const lines = bulkFaqText.split('\n').map((l) => l.trim()).filter(Boolean);
    const parsed = [];
    let currentQ = null;
    let currentA = [];
    for (const line of lines) {
      if (line.startsWith('¿') && line.endsWith('?')) {
        if (currentQ && currentA.length > 0) {
          parsed.push({ pregunta: currentQ, respuesta: currentA.join('\n'), imagenes: [], columnasImagenes: '1' });
        }
        currentQ = line;
        currentA = [];
      } else if (currentQ) {
        currentA.push(line);
      }
    }
    if (currentQ && currentA.length > 0) {
      parsed.push({ pregunta: currentQ, respuesta: currentA.join('\n'), imagenes: [], columnasImagenes: '1' });
    }
    if (!parsed.length) {
      alert('No se detectaron preguntas con formato "¿Pregunta?" seguidas de su respuesta.');
      return;
    }
    setFormData((prev) => ({ ...prev, preguntas: [...prev.preguntas, ...parsed] }));
    setBulkFaqText('');
    setShowBulkFaq(false);
  };

  const addFaqTemplate = () => {
    const n = formData.nombreEvento || '[EVENTO]';
    const template = [
      { pregunta: `¿Cuándo y dónde es ${n}?`, respuesta: '', imagenes: [], columnasImagenes: '1' },
      { pregunta: `¿Cómo y dónde comprar las entradas para ${n}?`, respuesta: '', imagenes: [], columnasImagenes: '1' },
      { pregunta: `¿Pueden asistir menores de edad a ${n}?`, respuesta: '', imagenes: [], columnasImagenes: '1' },
      { pregunta: `¿Quién produce ${n}?`, respuesta: 'Producido por [Indus3](https://www.instagram.com/indus3pro/).', imagenes: [], columnasImagenes: '1' }
    ];
    setFormData((prev) => ({ ...prev, preguntas: [...prev.preguntas, ...template] }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalSlug = (formData.id || slugify(formData.nombreEvento)).trim();
    if (!formData.nombreEvento.trim() || !finalSlug) {
      setStatusMsg({ text: 'El nombre y el slug del evento son obligatorios.', error: true });
      return;
    }

    setSaving(true);
    setStatusMsg({ text: 'Guardando evento en MySQL...', error: false });

    // Limpiar funciones
    const cleanFunciones = formData.fechasFunciones.filter(
      (f) => f.fechaISO || f.fechaTexto || f.lugar || f.linkEntradas
    );
    const firstFn = cleanFunciones[0] || {};
    const lastFn = cleanFunciones[cleanFunciones.length - 1] || firstFn;

    // Generar resumen de fecha/lugar para tarjetas y compatibilidad legacy
    const summaryFecha =
      cleanFunciones.length > 1
        ? cleanFunciones.map((f) => f.fechaTexto || f.fechaISO).filter(Boolean).join(' · ')
        : firstFn.fechaTexto || firstFn.fechaISO || '';

    const uniquePlaces = Array.from(
      new Set(cleanFunciones.map((f) => [f.lugar, f.ciudad].filter(Boolean).join(', ')).filter(Boolean))
    );
    const summaryLugar = uniquePlaces.join(' / ');

    // Primer texto limpio para descripcionEvento (compatibilidad) y SEO
    const firstTextBlock = formData.bloquesContenido.find((b) => b.type === 'text' && b.text?.trim());
    const plainDesc = firstTextBlock ? firstTextBlock.text.trim() : '';

    // Fechas ISO automáticas para EventSchema
    const schemaFechaInicio = firstFn.fechaISO
      ? `${firstFn.fechaISO}T${firstFn.horaShow || '20:00'}:00-04:00`
      : eventToEdit?.schemaFechaInicio || '';
    const schemaFechaFin = lastFn.fechaISO
      ? `${lastFn.fechaISO}T23:59:00-04:00`
      : eventToEdit?.schemaFechaFin || '';

    // Performers automáticos desde las biografías vinculadas
    const linkedBios = biografias.filter((b) => formData.artistas.includes(b.id));
    const autoPerformers = linkedBios.map((b) => ({
      type: b.type === 'banda' || b.type === 'duo' ? 'MusicGroup' : 'Person',
      name: b.name
    }));

    const payload = {
      ...(eventToEdit || {}),
      id: finalSlug,
      nombreEvento: formData.nombreEvento.trim(),
      fechaEvento: summaryFecha,
      lugarEvento: summaryLugar,
      aperturaPuertas: firstFn.horaApertura || '',
      comienzoShow: firstFn.horaShow || '',
      ventaEntradas: firstFn.linkEntradas || '',
      descripcionEvento: plainDesc,
      seoDescription: formData.seoDescription.trim(),
      keywords: formData.keywords.trim(),
      bloquesContenido: formData.bloquesContenido,
      fechasFunciones: cleanFunciones,
      artistas: formData.artistas,
      artistasTitulo: formData.artistasTitulo || 'principal',
      imagenPR: formData.imagenPR.trim() || formData.imagenBanner.trim(),
      imagenBanner: formData.imagenBanner.trim() || formData.imagenPR.trim(),
      flyerEvento: formData.flyerEvento.trim(),
      sidebarVideoUrl: formData.sidebarVideoUrl.trim(),
      sidebarVideoOrientation: formData.sidebarVideoOrientation || 'vertical',
      sidebarVideoPoster: formData.sidebarVideoPoster.trim(),
      sidebarInstagramReelId: formData.sidebarInstagramReelId.trim(),
      imagenTicketera: formData.imagenTicketera.trim(),
      patrocinadores: formData.patrocinadores.filter((p) => p.url?.trim()),
      preguntas: formData.preguntas.filter((p) => p.pregunta?.trim() || p.respuesta?.trim()),
      videosAdicionales: formData.videosAdicionales,
      restriccionesEdad: formData.restriccionesEdad.trim(),
      logisticaHigienicos: formData.logisticaHigienicos.trim(),
      esPasado: Boolean(formData.esPasado),
      status: formData.status || 'publicado',
      // Schema consolidado automáticamente
      schemaActivo: true,
      schemaNombre: formData.nombreEvento.trim(),
      schemaDescripcion: formData.seoDescription.trim() || plainDesc.slice(0, 155),
      schemaFechaInicioVal: firstFn.fechaISO || '',
      schemaFechaInicio,
      schemaFechaFinVal: lastFn.fechaISO || '',
      schemaFechaFin,
      schemaEventStatus: formData.schemaEventStatus,
      schemaPlaceName: firstFn.lugar || summaryLugar,
      schemaStreetAddress: formData.schemaStreetAddress.trim(),
      schemaAddressLocality: firstFn.ciudad || formData.schemaAddressLocality,
      schemaAddressCountry: formData.schemaAddressCountry,
      schemaOfferUrl: firstFn.linkEntradas || '',
      schemaOfferPrice: formData.schemaOfferPrice,
      schemaOfferPriceCurrency: formData.schemaOfferPriceCurrency,
      schemaOfferAvailability: firstFn.agotado ? 'SoldOut' : formData.schemaOfferAvailability,
      schemaPerformers: autoPerformers.length > 0 ? autoPerformers : eventToEdit?.schemaPerformers || [],
      schemaOrganizerName: formData.schemaOrganizerName || 'Indus3',
      schemaOrganizerUrl: formData.schemaOrganizerUrl || 'https://indus3pro.com'
    };

    try {
      const res = await fetch('https://api.indus3pro.com/eventos/save-event.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatusMsg({ text: '¡Evento guardado correctamente en MySQL!', error: false });
        if (onSuccess) onSuccess();
      } else {
        setStatusMsg({ text: 'Error al guardar: ' + (data.message || `HTTP ${res.status}`), error: true });
      }
    } catch (err) {
      setStatusMsg({ text: 'Error de conexión con el servidor.', error: true });
    } finally {
      setSaving(false);
    }
  };

  const filteredBios = biografias.filter((b) =>
    (b.name || '').toLowerCase().includes(bioSearch.toLowerCase().trim())
  );

  return (
    <div className="ev-admin-wrap">
      <form className="ev-admin-form" onSubmit={handleSubmit}>
        {/* ===================== 1. DATOS PRINCIPALES Y FECHAS ===================== */}
        <section className="ef-card ef-required">
          <div className="ef-head">
            <div>
              <h2>1. Datos Principales y Fechas del Evento</h2>
              <p>Soporta 1 sola fecha o múltiples fechas, horarios, ciudades y links de entradas (giras).</p>
            </div>
            <span className="ef-pill ef-pill-req">Obligatorio</span>
          </div>

          <div className="ef-grid-3">
            <div className="ef-field">
              <label>Nombre del Evento *</label>
              <input
                type="text"
                value={formData.nombreEvento}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    nombreEvento: val,
                    id: slugTouched ? prev.id : slugify(val)
                  }));
                }}
                placeholder="Ej: Farruko en Caracas 2026"
                required
              />
            </div>
            <div className="ef-field">
              <label>Slug URL (/eventos/...)</label>
              <input
                type="text"
                value={formData.id}
                onChange={(e) => {
                  setSlugTouched(true);
                  setFormData((prev) => ({ ...prev, id: slugify(e.target.value) }));
                }}
                placeholder="farruko-caracas-2026"
                required
              />
            </div>
            <div className="ef-field">
              <label>Estado</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value }))}
              >
                <option value="publicado">🟢 Publicado</option>
                <option value="draft">📝 Borrador</option>
              </select>
            </div>
          </div>

          <div className="ef-grid-2" style={{ marginTop: '12px' }}>
            <div className="ef-field">
              <label>Restricciones de Edad (Opcional)</label>
              <input
                type="text"
                value={formData.restriccionesEdad}
                onChange={(e) => setFormData((prev) => ({ ...prev, restriccionesEdad: e.target.value }))}
                placeholder="Ej: Todo público / Mayores de 18 años"
              />
            </div>
            <label className="ef-toggle" style={{ alignSelf: 'end', paddingBottom: '10px' }}>
              <input
                type="checkbox"
                checked={formData.esPasado}
                onChange={(e) => setFormData((prev) => ({ ...prev, esPasado: e.target.checked }))}
              />
              <span>Marcar manualmente como <strong>Evento Pasado</strong> (también se detecta solo al pasar la fecha)</span>
            </label>
          </div>

          {/* Lista de Fechas / Funciones */}
          <div className="ef-subbox">
            <div className="ef-subhead">
              <strong>📅 Fechas, Recintos y Entradas ({formData.fechasFunciones.length})</strong>
              <button
                type="button"
                className="ef-btn ef-btn-blue"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    fechasFunciones: [...prev.fechasFunciones, emptyFuncion()]
                  }))
                }
              >
                + Añadir otra fecha / ciudad
              </button>
            </div>

            {formData.fechasFunciones.map((fn, idx) => (
              <div key={idx} className="ef-fn-row">
                <div className="ef-fn-head">
                  <span>Función #{idx + 1}</span>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <label className="ef-toggle" style={{ margin: 0, fontSize: '0.78rem' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(fn.agotado)}
                        onChange={(e) => updateFuncion(idx, 'agotado', e.target.checked)}
                      />
                      <span>Agotado (Sold Out)</span>
                    </label>
                    {formData.fechasFunciones.length > 1 && (
                      <button
                        type="button"
                        className="ef-btn-del"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            fechasFunciones: prev.fechasFunciones.filter((_, i) => i !== idx)
                          }))
                        }
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                </div>

                <div className="ef-grid-4">
                  <div className="ef-field">
                    <label>Fecha exacta (SEO + auto-pasado)</label>
                    <input
                      type="date"
                      value={fn.fechaISO || ''}
                      onChange={(e) => updateFuncion(idx, 'fechaISO', e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label>Fecha visible (ej: Sáb 15 Ago 2026)</label>
                    <input
                      type="text"
                      value={fn.fechaTexto || ''}
                      onChange={(e) => updateFuncion(idx, 'fechaTexto', e.target.value)}
                      placeholder="Sábado 15 de Agosto 2026"
                    />
                  </div>
                  <div className="ef-field">
                    <label>Apertura Puertas</label>
                    <input
                      type="time"
                      value={fn.horaApertura || ''}
                      onChange={(e) => updateFuncion(idx, 'horaApertura', e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label>Hora Show</label>
                    <input
                      type="time"
                      value={fn.horaShow || ''}
                      onChange={(e) => updateFuncion(idx, 'horaShow', e.target.value)}
                    />
                  </div>
                </div>

                <div className="ef-grid-3" style={{ marginTop: '8px' }}>
                  <div className="ef-field">
                    <label>Recinto / Lugar</label>
                    <input
                      type="text"
                      value={fn.lugar || ''}
                      onChange={(e) => updateFuncion(idx, 'lugar', e.target.value)}
                      placeholder="Ej: Poliedro de Caracas"
                    />
                  </div>
                  <div className="ef-field">
                    <label>Ciudad</label>
                    <input
                      type="text"
                      value={fn.ciudad || ''}
                      onChange={(e) => updateFuncion(idx, 'ciudad', e.target.value)}
                      placeholder="Ej: Caracas, Venezuela"
                    />
                  </div>
                  <div className="ef-field">
                    <label>Link Compra de Entradas</label>
                    <input
                      type="url"
                      value={fn.linkEntradas || ''}
                      onChange={(e) => updateFuncion(idx, 'linkEntradas', e.target.value)}
                      placeholder="https://ticketera.com/..."
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ===================== 2. BLOQUES DE CONTENIDO ===================== */}
        <section className="ef-card ef-required">
          <div className="ef-head">
            <div>
              <h2>2. Descripción y Bloques de Contenido</h2>
              <p>Intercala párrafos, imágenes (1–3 columnas) y videos MP4 en el orden exacto que necesites.</p>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" className="ef-btn ef-btn-blue" onClick={() => addBlock('text')}>
                + 📝 Párrafo
              </button>
              <button type="button" className="ef-btn ef-btn-teal" onClick={() => addBlock('images')}>
                + 🖼️ Imágenes
              </button>
              <button type="button" className="ef-btn ef-btn-purple" onClick={() => addBlock('video')}>
                + 🎬 Video MP4
              </button>
            </div>
          </div>

          <div className="ef-blocks-list">
            {formData.bloquesContenido.map((blk, idx) => (
              <div key={idx} className="ef-block-item">
                <div className="ef-block-bar">
                  <span className="ef-block-label">
                    {blk.type === 'text' && `📝 Bloque #${idx + 1} · Texto / Párrafos`}
                    {blk.type === 'images' && `🖼️ Bloque #${idx + 1} · Galería de Imágenes`}
                    {blk.type === 'video' && `🎬 Bloque #${idx + 1} · Video MP4`}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" className="ef-btn-xs" onClick={() => moveBlock(idx, -1)} disabled={idx === 0}>↑</button>
                    <button type="button" className="ef-btn-xs" onClick={() => moveBlock(idx, 1)} disabled={idx === formData.bloquesContenido.length - 1}>↓</button>
                    <button type="button" className="ef-btn-del" onClick={() => removeBlock(idx)}>Eliminar</button>
                  </div>
                </div>

                {blk.type === 'text' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      type="text"
                      value={blk.heading || ''}
                      onChange={(e) => {
                        const next = [...formData.bloquesContenido];
                        next[idx] = { ...next[idx], heading: e.target.value };
                        setFormData((prev) => ({ ...prev, bloquesContenido: next }));
                      }}
                      placeholder="Subtítulo opcional (ej: Una noche inolvidable en Caracas)"
                    />
                    <textarea
                      rows={4}
                      value={blk.text || ''}
                      onChange={(e) => {
                        const next = [...formData.bloquesContenido];
                        next[idx] = { ...next[idx], text: e.target.value };
                        setFormData((prev) => ({ ...prev, bloquesContenido: next }));
                      }}
                      placeholder="Escribe los párrafos aquí... Admite enlaces [texto](https://...)"
                    />
                  </div>
                )}

                {blk.type === 'images' && (
                  <div>
                    <div className="ef-inline" style={{ marginBottom: '10px' }}>
                      <select
                        value={blk.columns || '2'}
                        style={{ maxWidth: '160px' }}
                        onChange={(e) => {
                          const next = [...formData.bloquesContenido];
                          next[idx] = { ...next[idx], columns: e.target.value };
                          setFormData((prev) => ({ ...prev, bloquesContenido: next }));
                        }}
                      >
                        <option value="1">1 Columna (Ancho completo)</option>
                        <option value="2">2 Columnas</option>
                        <option value="3">3 Columnas</option>
                      </select>
                      <label className="ef-btn ef-btn-blue">
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            handleUploadBlockImages(idx, e.target.files);
                            e.target.value = '';
                          }}
                        />
                        {uploadingKey === `img-blk-${idx}` ? '⏳ Subiendo...' : '📁 Subir Fotos'}
                      </label>
                    </div>
                    {(blk.images || []).length > 0 && (
                      <div className="ef-mini-gallery">
                        {blk.images.map((im, imIdx) => (
                          <div key={imIdx} className="ef-mini-img">
                            <img src={im.url} alt={im.alt || ''} />
                            <input
                              type="text"
                              value={im.alt || ''}
                              placeholder="Alt SEO"
                              onChange={(e) => {
                                const next = [...formData.bloquesContenido];
                                const imgs = [...next[idx].images];
                                imgs[imIdx] = { ...imgs[imIdx], alt: e.target.value };
                                next[idx] = { ...next[idx], images: imgs };
                                setFormData((prev) => ({ ...prev, bloquesContenido: next }));
                              }}
                            />
                            <button
                              type="button"
                              className="ef-img-x"
                              onClick={() => {
                                const next = [...formData.bloquesContenido];
                                next[idx] = {
                                  ...next[idx],
                                  images: next[idx].images.filter((_, i) => i !== imIdx)
                                };
                                setFormData((prev) => ({ ...prev, bloquesContenido: next }));
                              }}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {blk.type === 'video' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div className="ef-inline">
                      <select
                        value={blk.videoOrientation || 'horizontal'}
                        style={{ maxWidth: '200px' }}
                        onChange={(e) => {
                          const next = [...formData.bloquesContenido];
                          next[idx] = { ...next[idx], videoOrientation: e.target.value };
                          setFormData((prev) => ({ ...prev, bloquesContenido: next }));
                        }}
                      >
                        <option value="horizontal">📺 Horizontal (16:9)</option>
                        <option value="vertical">📱 Vertical / Reel (9:16)</option>
                        <option value="square">🟦 Cuadrado (1:1)</option>
                      </select>
                      <label className="ef-btn ef-btn-purple">
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadBlockVideo(idx, f);
                            e.target.value = '';
                          }}
                        />
                        {uploadingKey === `vid-${idx}` ? `⏳ ${videoProgress[idx] || 0}%` : '📁 Subir MP4 (Fragmentado)'}
                      </label>
                    </div>
                    <input
                      type="url"
                      value={blk.videoUrl || ''}
                      placeholder="URL de Video MP4 o Link de YouTube (normal o Short)"
                      onChange={(e) => {
                        const val = e.target.value;
                        const isYt = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))/i.test(val);
                        const next = [...formData.bloquesContenido];
                        next[idx] = {
                          ...next[idx],
                          videoUrl: val,
                          ...(isYt ? { videoOrientation: val.includes('/shorts/') ? 'vertical' : 'horizontal' } : {})
                        };
                        setFormData((prev) => ({ ...prev, bloquesContenido: next }));
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ===================== 3. ARTISTAS VINCULADOS A BIOGRAFÍAS ===================== */}
        <section className="ef-card ef-green-card">
          <div className="ef-head">
            <div>
              <h2>3. Artistas del Evento (Vinculado a Biografías)</h2>
              <p>Toma automáticamente foto, nombre, origen, géneros, enlace <code>/biografias/slug</code> y performers SEO.</p>
            </div>
            <span className="ef-pill ef-pill-green">{formData.artistas.length} vinculado(s)</span>
          </div>

          <div className="ef-grid-2" style={{ marginBottom: '12px' }}>
            <input
              type="text"
              value={bioSearch}
              onChange={(e) => setBioSearch(e.target.value)}
              placeholder="🔍 Buscar artista por nombre..."
            />
            <select
              value={formData.artistasTitulo}
              onChange={(e) => setFormData((prev) => ({ ...prev, artistasTitulo: e.target.value }))}
              title="Cómo se titulará esta sección en la página del evento"
            >
              <option value="principal">Título: Sobre el Artista / Artistas Principales (ej: Farruko)</option>
              <option value="invitado">Título: Artista(s) Invitado(s) (ej: VGS, BRESH)</option>
              <option value="lineup">Título: Lineup / Talento Confirmado</option>
            </select>
          </div>

          <div className="ef-chips-wrap">
            {filteredBios.map((bio) => {
              const active = formData.artistas.includes(bio.id);
              return (
                <button
                  key={bio.id}
                  type="button"
                  className={`ef-bio-chip ${active ? 'active' : ''}`}
                  onClick={() => toggleArtista(bio.id)}
                >
                  {bio.squareImg && <img src={bio.squareImg} alt={bio.name} />}
                  <span>{active ? '✓ ' : '+ '}{bio.name}</span>
                </button>
              );
            })}
            {filteredBios.length === 0 && (
              <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>No se encontraron biografías.</span>
            )}
          </div>
        </section>

        {/* ===================== 4. IMÁGENES PRINCIPALES Y PATROCINADORES ===================== */}
        <section className="ef-card">
          <div className="ef-head">
            <div>
              <h2>4. Imágenes Principales y Aliados</h2>
              <p>Banner principal para la cabecera/SEO, flyer vertical para cartelera y logos de patrocinadores.</p>
            </div>
            <span className="ef-pill ef-pill-opt">Opcional</span>
          </div>

          <div className="ef-grid-2">
            <div className="ef-field">
              <label>Banner Hero / PR (16:9)</label>
              <div className="ef-inline">
                <input
                  type="text"
                  value={formData.imagenPR}
                  onChange={(e) => setFormData((prev) => ({ ...prev, imagenPR: e.target.value, imagenBanner: e.target.value }))}
                  placeholder="https://..."
                />
                <label className="ef-btn ef-btn-blue">
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingKey('pr');
                      try {
                        const url = await uploadEventImage(f);
                        setFormData((prev) => ({ ...prev, imagenPR: url, imagenBanner: url }));
                      } catch (err) {
                        setStatusMsg({ text: err.message, error: true });
                      } finally {
                        setUploadingKey('');
                      }
                    }}
                  />
                  {uploadingKey === 'pr' ? '...' : 'Subir'}
                </label>
              </div>
              {formData.imagenPR && <img src={formData.imagenPR} alt="Banner" className="ef-img-preview" />}
            </div>

            <div className="ef-field">
              <label>Flyer Vertical (Cartelera y Sidebar)</label>
              <div className="ef-inline">
                <input
                  type="text"
                  value={formData.flyerEvento}
                  onChange={(e) => setFormData((prev) => ({ ...prev, flyerEvento: e.target.value }))}
                  placeholder="https://..."
                />
                <label className="ef-btn ef-btn-blue">
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingKey('flyer');
                      try {
                        const url = await uploadEventImage(f);
                        setFormData((prev) => ({ ...prev, flyerEvento: url }));
                      } catch (err) {
                        setStatusMsg({ text: err.message, error: true });
                      } finally {
                        setUploadingKey('');
                      }
                    }}
                  />
                  {uploadingKey === 'flyer' ? '...' : 'Subir'}
                </label>
              </div>
              {formData.flyerEvento && <img src={formData.flyerEvento} alt="Flyer" className="ef-img-preview" />}
            </div>
          </div>

          {/* Video MP4 o Instagram Reel debajo de la Ficha del Evento (Sidebar) */}
          <div className="ef-subbox">
            <div className="ef-subhead">
              <strong>🎬 Video o Reel debajo de la Ficha del Evento (Opcional)</strong>
              <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                Si lo dejas vacío, se mostrará el Flyer Vertical
              </span>
            </div>
            <div className="ef-grid-2">
              <div className="ef-field">
                <label>Formato (aplica a Video MP4 y a Instagram Reel ID)</label>
                <div className="ef-inline">
                  <select
                    value={formData.sidebarVideoOrientation}
                    style={{ maxWidth: '185px' }}
                    onChange={(e) => setFormData((prev) => ({ ...prev, sidebarVideoOrientation: e.target.value }))}
                  >
                    <option value="vertical">📱 Vertical (9:16)</option>
                    <option value="square">🟦 Cuadrado (1:1)</option>
                    <option value="horizontal">📺 Horizontal (16:9)</option>
                  </select>
                  <label className="ef-btn ef-btn-purple">
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadSidebarVideo(f);
                        e.target.value = '';
                      }}
                    />
                    {uploadingKey === 'sidebar-vid' ? `⏳ ${videoProgress.sidebar || 0}%` : '📁 Subir MP4'}
                  </label>
                </div>
                <input
                  type="url"
                  value={formData.sidebarVideoUrl}
                  placeholder="URL Video MP4 o Link de YouTube (normal o Short)"
                  style={{ marginTop: '6px' }}
                  onChange={(e) => {
                    const val = e.target.value;
                    const isYt = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))/i.test(val);
                    setFormData((prev) => ({
                      ...prev,
                      sidebarVideoUrl: val,
                      ...(isYt ? { sidebarVideoOrientation: val.includes('/shorts/') ? 'vertical' : 'horizontal' } : {})
                    }));
                  }}
                />
              </div>

              <div className="ef-field">
                <label>o Instagram Reel ID (alternativo)</label>
                <input
                  type="text"
                  value={formData.sidebarInstagramReelId}
                  placeholder="Ej: DWy3bQTkXWJ"
                  onChange={(e) => setFormData((prev) => ({ ...prev, sidebarInstagramReelId: e.target.value }))}
                />
                <span style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                  Se recorta automáticamente para mostrar solo el reproductor (igual que en Biografías).
                </span>
              </div>
            </div>
          </div>

          {/* Patrocinadores */}
          <div className="ef-subbox">
            <div className="ef-subhead">
              <strong>🤝 Patrocinadores / Aliados ({formData.patrocinadores.length})</strong>
              <button
                type="button"
                className="ef-btn"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    patrocinadores: [...prev.patrocinadores, { name: '', url: '' }]
                  }))
                }
              >
                + Añadir Patrocinador
              </button>
            </div>
            {formData.patrocinadores.map((pat, idx) => (
              <div key={idx} className="ef-inline" style={{ marginTop: '8px' }}>
                <input
                  type="text"
                  value={pat.name}
                  placeholder="Nombre (ej: Movilnet_e)"
                  style={{ maxWidth: '180px' }}
                  onChange={(e) => {
                    const next = [...formData.patrocinadores];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setFormData((prev) => ({ ...prev, patrocinadores: next }));
                  }}
                />
                <input
                  type="text"
                  value={pat.url}
                  placeholder="URL del logo"
                  onChange={(e) => {
                    const next = [...formData.patrocinadores];
                    next[idx] = { ...next[idx], url: e.target.value };
                    setFormData((prev) => ({ ...prev, patrocinadores: next }));
                  }}
                />
                <label className="ef-btn ef-btn-blue">
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const url = await uploadEventImage(f);
                        const next = [...formData.patrocinadores];
                        next[idx] = { ...next[idx], url };
                        setFormData((prev) => ({ ...prev, patrocinadores: next }));
                      } catch (err) {
                        setStatusMsg({ text: err.message, error: true });
                      }
                    }}
                  />
                  Subir
                </label>
                <button
                  type="button"
                  className="ef-btn-del"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      patrocinadores: prev.patrocinadores.filter((_, i) => i !== idx)
                    }))
                  }
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* ===================== 5. PREGUNTAS FRECUENTES (FAQ) ===================== */}
        <section className="ef-card">
          <div className="ef-head">
            <div>
              <h2>5. Preguntas Frecuentes (FAQ · SEO Google)</h2>
              <p>Genera acordeón + Schema <code>FAQPage</code> automático. Admite enlaces <code>[texto](url)</code> e imágenes.</p>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" className="ef-btn" onClick={addFaqTemplate}>
                ✨ Plantilla base
              </button>
              <button type="button" className="ef-btn" onClick={() => setShowBulkFaq((v) => !v)}>
                📋 Pegar bloque
              </button>
              <button
                type="button"
                className="ef-btn ef-btn-green"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    preguntas: [...prev.preguntas, { pregunta: '', respuesta: '', imagenes: [], columnasImagenes: '1' }]
                  }))
                }
              >
                + Pregunta
              </button>
            </div>
          </div>

          {showBulkFaq && (
            <div className="ef-subbox" style={{ marginBottom: '12px' }}>
              <textarea
                rows={5}
                value={bulkFaqText}
                onChange={(e) => setBulkFaqText(e.target.value)}
                placeholder={'¿Dónde es el evento?\nEn el Poliedro de Caracas...\n\n¿Cómo compro entradas?\nA través de [Maketicket](https://...)'}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" className="ef-btn" onClick={() => setShowBulkFaq(false)}>Cancelar</button>
                <button type="button" className="ef-btn ef-btn-green" onClick={handleParseBulkFaq}>Detectar FAQs</button>
              </div>
            </div>
          )}

          {formData.preguntas.map((q, idx) => (
            <div key={idx} className="ef-block-item" style={{ marginBottom: '10px' }}>
              <div className="ef-block-bar">
                <span className="ef-block-label">Pregunta #{idx + 1}</span>
                <button
                  type="button"
                  className="ef-btn-del"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      preguntas: prev.preguntas.filter((_, i) => i !== idx)
                    }))
                  }
                >
                  Eliminar
                </button>
              </div>
              <input
                type="text"
                value={q.pregunta || ''}
                placeholder="¿Pregunta?"
                style={{ marginBottom: '8px' }}
                onChange={(e) => {
                  const next = [...formData.preguntas];
                  next[idx] = { ...next[idx], pregunta: e.target.value };
                  setFormData((prev) => ({ ...prev, preguntas: next }));
                }}
              />
              <textarea
                rows={3}
                value={q.respuesta || ''}
                placeholder="Respuesta (admite enlaces [texto](url))..."
                onChange={(e) => {
                  const next = [...formData.preguntas];
                  next[idx] = { ...next[idx], respuesta: e.target.value };
                  setFormData((prev) => ({ ...prev, preguntas: next }));
                }}
              />
            </div>
          ))}
        </section>

        {/* ===================== 6. SEO AVANZADO (COLAPSABLE Y AUTO-LLENADO) ===================== */}
        <section className="ef-card">
          <button
            type="button"
            className="ef-collapse-trigger"
            onClick={() => setShowAdvancedSeo((v) => !v)}
          >
            <span>⚙️ 6. SEO & EventSchema Avanzado (Opcional — ya se genera automáticamente arriba)</span>
            <span>{showAdvancedSeo ? '▴ Ocultar' : '▾ Abrir'}</span>
          </button>

          {showAdvancedSeo && (
            <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="ef-field">
                <label>Meta Descripción SEO (140–155 caracteres · si se deja vacía se extrae del 1er párrafo)</label>
                <input
                  type="text"
                  value={formData.seoDescription}
                  onChange={(e) => setFormData((prev) => ({ ...prev, seoDescription: e.target.value }))}
                  placeholder="Resumen corto para Google y WhatsApp..."
                />
              </div>
              <div className="ef-grid-3">
                <div className="ef-field">
                  <label>Precio desde (USD, opcional)</label>
                  <input
                    type="number"
                    value={formData.schemaOfferPrice}
                    onChange={(e) => setFormData((prev) => ({ ...prev, schemaOfferPrice: e.target.value }))}
                    placeholder="Ej: 45"
                  />
                </div>
                <div className="ef-field">
                  <label>Disponibilidad</label>
                  <select
                    value={formData.schemaOfferAvailability}
                    onChange={(e) => setFormData((prev) => ({ ...prev, schemaOfferAvailability: e.target.value }))}
                  >
                    <option value="InStock">Disponible (InStock)</option>
                    <option value="PreOrder">Preventa (PreOrder)</option>
                    <option value="SoldOut">Agotado (SoldOut)</option>
                  </select>
                </div>
                <div className="ef-field">
                  <label>Estado del Evento (Google)</label>
                  <select
                    value={formData.schemaEventStatus}
                    onChange={(e) => setFormData((prev) => ({ ...prev, schemaEventStatus: e.target.value }))}
                  >
                    <option value="EventScheduled">Programado</option>
                    <option value="EventRescheduled">Reprogramado</option>
                    <option value="EventPostponed">Pospuesto</option>
                    <option value="EventCancelled">Cancelado</option>
                  </select>
                </div>
              </div>
              <div className="ef-grid-2">
                <div className="ef-field">
                  <label>Dirección exacta (Opcional)</label>
                  <input
                    type="text"
                    value={formData.schemaStreetAddress}
                    onChange={(e) => setFormData((prev) => ({ ...prev, schemaStreetAddress: e.target.value }))}
                    placeholder="Ej: Autopista Valle-Coche, La Rinconada"
                  />
                </div>
                <div className="ef-field">
                  <label>Keywords (Opcional)</label>
                  <input
                    type="text"
                    value={formData.keywords}
                    onChange={(e) => setFormData((prev) => ({ ...prev, keywords: e.target.value }))}
                    placeholder="concierto, caracas, 2026..."
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ===================== GUARDAR ===================== */}
        <div className="ef-submit-bar">
          {statusMsg.text && (
            <div className={`ef-status ${statusMsg.error ? 'err' : 'ok'}`}>{statusMsg.text}</div>
          )}
          <button type="submit" className="ef-submit-btn" disabled={saving || Boolean(uploadingKey)}>
            {saving ? '⏳ Guardando Evento en MySQL...' : '💾 Guardar Evento'}
          </button>
        </div>
      </form>

      <style>{`
        .ev-admin-wrap { max-width: 980px; margin: 0 auto; color: #f1f5f9; }
        .ev-admin-form { display: flex; flex-direction: column; gap: 18px; }
        .ef-card { background: #111827; border: 1px solid #1f2937; border-radius: 14px; padding: 20px; }
        .ef-required { border-color: rgba(59, 130, 246, 0.35); }
        .ef-green-card { border-color: rgba(16, 185, 129, 0.35); }
        .ef-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.07); flex-wrap: wrap; }
        .ef-head h2 { margin: 0; font-size: 1.12rem; color: #f8fafc; }
        .ef-head p { margin: 3px 0 0; font-size: 0.8rem; color: #94a3b8; }
        .ef-pill { font-size: 0.72rem; font-weight: 700; padding: 4px 10px; border-radius: 999px; text-transform: uppercase; }
        .ef-pill-req { background: #1d4ed8; color: #fff; }
        .ef-pill-opt { background: #1e293b; color: #94a3b8; border: 1px solid #334155; }
        .ef-pill-green { background: #065f46; color: #a7f3d0; }

        .ef-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .ef-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
        .ef-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
        .ef-field { display: flex; flex-direction: column; gap: 5px; }
        .ef-field label { font-size: 0.78rem; font-weight: 600; color: #cbd5e1; }
        .ev-admin-wrap input[type="text"],
        .ev-admin-wrap input[type="url"],
        .ev-admin-wrap input[type="date"],
        .ev-admin-wrap input[type="time"],
        .ev-admin-wrap input[type="number"],
        .ev-admin-wrap select,
        .ev-admin-wrap textarea {
          background: #0f172a; border: 1px solid #334155; color: #f8fafc;
          padding: 9px 11px; border-radius: 8px; font-family: inherit; font-size: 0.88rem; width: 100%; box-sizing: border-box;
        }
        .ev-admin-wrap input:focus, .ev-admin-wrap select:focus, .ev-admin-wrap textarea:focus { border-color: #3b82f6; outline: none; }

        .ef-subbox { margin-top: 14px; padding: 14px; background: rgba(15, 23, 42, 0.6); border: 1px solid #1e293b; border-radius: 10px; }
        .ef-subhead { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
        .ef-fn-row { background: #0b1120; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; margin-top: 10px; }
        .ef-fn-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 0.82rem; font-weight: 700; color: #93c5fd; }

        .ef-blocks-list { display: flex; flex-direction: column; gap: 12px; }
        .ef-block-item { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; }
        .ef-block-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
        .ef-block-label { font-size: 0.82rem; font-weight: 700; color: #93c5fd; }

        .ef-inline { display: flex; gap: 8px; align-items: center; }
        .ef-inline input { flex: 1; }
        .ef-toggle { display: flex; align-items: center; gap: 8px; font-size: 0.84rem; color: #cbd5e1; cursor: pointer; }
        .ef-toggle input { width: auto; }

        .ef-btn { background: #1e293b; border: 1px solid #334155; color: #e2e8f0; padding: 7px 12px; border-radius: 8px; font-size: 0.8rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
        .ef-btn-blue { background: #2563eb; border-color: #2563eb; color: #fff; }
        .ef-btn-teal { background: #0f766e; border-color: #0f766e; color: #fff; }
        .ef-btn-purple { background: #7c3aed; border-color: #7c3aed; color: #fff; }
        .ef-btn-green { background: #059669; border-color: #059669; color: #fff; }
        .ef-btn-xs { background: #1e293b; border: 1px solid #334155; color: #cbd5e1; padding: 3px 8px; border-radius: 6px; cursor: pointer; }
        .ef-btn-del { background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4); color: #fca5a5; padding: 4px 10px; border-radius: 6px; font-size: 0.78rem; cursor: pointer; }

        .ef-chips-wrap { display: flex; flex-wrap: wrap; gap: 8px; }
        .ef-bio-chip { display: flex; align-items: center; gap: 8px; background: #0f172a; border: 1px solid #334155; color: #cbd5e1; padding: 6px 12px; border-radius: 999px; font-size: 0.84rem; cursor: pointer; }
        .ef-bio-chip img { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; }
        .ef-bio-chip.active { background: rgba(16, 185, 129, 0.2); border-color: #10b981; color: #a7f3d0; font-weight: 600; }

        .ef-img-preview { margin-top: 8px; max-height: 110px; border-radius: 8px; object-fit: cover; border: 1px solid #334155; }
        .ef-mini-gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 10px; }
        .ef-mini-img { position: relative; background: #0b1120; border: 1px solid #334155; border-radius: 8px; padding: 6px; display: flex; flex-direction: column; gap: 6px; }
        .ef-mini-img img { width: 100%; aspect-ratio: 4/3; object-fit: cover; border-radius: 6px; }
        .ef-mini-img input { font-size: 0.74rem !important; padding: 4px 6px !important; }
        .ef-img-x { position: absolute; top: 8px; right: 8px; width: 22px; height: 22px; border-radius: 50%; background: rgba(239, 68, 68, 0.9); color: #fff; border: none; cursor: pointer; }

        .ef-collapse-trigger { width: 100%; background: none; border: none; color: #bef264; font-size: 0.95rem; font-weight: 700; display: flex; justify-content: space-between; align-items: center; cursor: pointer; padding: 0; }
        .ef-submit-bar { display: flex; flex-direction: column; gap: 10px; }
        .ef-status { padding: 10px 14px; border-radius: 8px; font-size: 0.88rem; font-weight: 600; }
        .ef-status.ok { background: rgba(16, 185, 129, 0.15); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.4); }
        .ef-status.err { background: rgba(239, 68, 68, 0.15); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.4); }
        .ef-submit-btn { width: 100%; background: linear-gradient(90deg, #2563eb, #3b82f6); color: #fff; border: none; padding: 15px; border-radius: 12px; font-size: 1rem; font-weight: 700; cursor: pointer; }
        .ef-submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        @media (max-width: 768px) {
          .ef-grid-2, .ef-grid-3, .ef-grid-4 { grid-template-columns: 1fr; }
        }
      `}</style>
    </div>
  );
};

export default EventForm;
