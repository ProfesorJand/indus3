import React, { useState, useEffect, useRef } from 'react';
import { JOB_TITLE, TYPE, GENRE, ROL } from '@stores/biografias';
import { getEventos } from '@stores/eventos';

const slugify = (text = '') =>
  String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const BioForm = ({ bioToEdit = null, onSuccess }) => {
  const isEditing = Boolean(bioToEdit?.id);

  const initialState = {
    id: bioToEdit?.id || '',
    type: (bioToEdit?.type || TYPE[0]).toLowerCase(),
    name: bioToEdit?.name || '',
    realName: bioToEdit?.realName || bioToEdit?.alternateName || '',
    jobTitle: bioToEdit?.jobTitle || JOB_TITLE[0],
    seoTitle: bioToEdit?.seoTitle || '',
    seoDescription: bioToEdit?.seoDescription || '',
    description: Array.isArray(bioToEdit?.description)
      ? bioToEdit.description.join('\n\n')
      : bioToEdit?.description || '',
    squareImg: bioToEdit?.squareImg || '',
    bannerImg: bioToEdit?.bannerImg || '',
    foundingLocation: bioToEdit?.foundingLocation || '',
    foundingDate: bioToEdit?.foundingDate || '',
    genre: Array.isArray(bioToEdit?.genre) ? bioToEdit.genre : [],
    members: Array.isArray(bioToEdit?.members) ? bioToEdit.members : [],
    awards: Array.isArray(bioToEdit?.awards) ? bioToEdit.awards.filter(Boolean) : [],
    idSpotify: bioToEdit?.idSpotify || '',
    showSpotify:
      typeof bioToEdit?.showSpotify === 'boolean'
        ? bioToEdit.showSpotify
        : Boolean(bioToEdit?.idSpotify),
    cancionesText: Array.isArray(bioToEdit?.cancionesMasEscuchadas)
      ? bioToEdit.cancionesMasEscuchadas.filter(Boolean).join('\n')
      : '',
    instagramReelId: bioToEdit?.instagramReelId || '',
    instagramReelVideo: bioToEdit?.instagramReelVideo || '',
    videoOrientation: bioToEdit?.videoOrientation || 'vertical', // 'vertical' | 'square' | 'horizontal'
    videoPoster: bioToEdit?.videoPoster || '',
    gallery: Array.isArray(bioToEdit?.gallery) ? bioToEdit.gallery : [],
    faqs: Array.isArray(bioToEdit?.faqs) ? bioToEdit.faqs : [],
    relatedEventUrl: bioToEdit?.relatedEventUrl || '',
    relatedEventName: bioToEdit?.relatedEventName || '',
    status: bioToEdit?.status || 'publicado'
  };

  const [formData, setFormData] = useState(initialState);
  const [slugTouched, setSlugTouched] = useState(isEditing);
  const [status, setStatus] = useState({ text: '', error: false });
  const [saving, setSaving] = useState(false);
  const [eventos, setEventos] = useState([]);

  // Inputs auxiliares
  const [customGenre, setCustomGenre] = useState('');
  const [customAward, setCustomAward] = useState('');
  const [galleryUrlInput, setGalleryUrlInput] = useState('');
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [uploadingProfile, setUploadingProfile] = useState(false);
  const [showSeoFields, setShowSeoFields] = useState(
    Boolean(bioToEdit?.seoTitle || bioToEdit?.seoDescription)
  );
  const [showBulkFaq, setShowBulkFaq] = useState(false);
  const [bulkFaqText, setBulkFaqText] = useState('');

  // Estados para subida de video por fragmentos + miniatura
  const [videoFile, setVideoFile] = useState(null);
  const [videoThumbSecond, setVideoThumbSecond] = useState(3);
  const [videoThumbPreview, setVideoThumbPreview] = useState(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const videoInputRef = useRef(null);

  const getToken = () =>
    (typeof window !== 'undefined' &&
      (sessionStorage.getItem('indus3_admin_token') ||
        localStorage.getItem('indus3_admin_token'))) ||
    import.meta.env.PUBLIC_BACKEND_AUTH_KEY ||
    '';

  useEffect(() => {
    getEventos()
      .then((data) => {
        if (Array.isArray(data)) {
          setEventos(data.filter((ev) => ev.id && !String(ev.id).startsWith('__indus3_')));
        }
      })
      .catch(console.error);
  }, []);

  // Extraer miniatura del video en el segundo indicado mediante Canvas
  const extractVideoThumb = (file, second = 3) => {
    if (!file || typeof document === 'undefined') return;
    try {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.src = URL.createObjectURL(file);
      video.muted = true;
      video.playsInline = true;

      video.onloadedmetadata = () => {
        const t = Math.min(Math.max(0, Number(second) || 0), Math.max(0, (video.duration || 1) - 0.2));
        video.currentTime = t;
      };

      video.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 640;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          setVideoThumbPreview(canvas.toDataURL('image/jpeg', 0.85));
        } finally {
          URL.revokeObjectURL(video.src);
        }
      };

      video.onerror = () => URL.revokeObjectURL(video.src);
    } catch (e) {
      console.warn('No se pudo extraer miniatura:', e);
    }
  };

  const handleNameChange = (e) => {
    const val = e.target.value;
    setFormData((prev) => ({
      ...prev,
      name: val,
      id: slugTouched ? prev.id : slugify(val)
    }));
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'id') setSlugTouched(true);
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Subir imagen (perfil o galería)
  const uploadSingleImage = async (file) => {
    const slug = formData.id || slugify(formData.name) || 'general';
    const fd = new FormData();
    fd.append('image', file);
    fd.append('slug', slug);
    fd.append('name', formData.name || slug);

    const res = await fetch('https://api.indus3pro.com/biografias/subir_imagen.php', {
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

  const handleProfileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!formData.name) {
      alert('Ingresa primero el nombre del artista para nombrar el archivo.');
      return;
    }
    setUploadingProfile(true);
    setStatus({ text: 'Subiendo foto de perfil...', error: false });
    try {
      const url = await uploadSingleImage(file);
      setFormData((prev) => ({ ...prev, squareImg: url }));
      setStatus({ text: 'Foto de perfil subida correctamente.', error: false });
    } catch (err) {
      setStatus({ text: 'Error al subir foto: ' + err.message, error: true });
    } finally {
      setUploadingProfile(false);
    }
  };

  const handleGalleryFilesUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (!formData.name) {
      alert('Ingresa primero el nombre del artista antes de subir fotos a la galería.');
      return;
    }
    setUploadingGallery(true);
    setStatus({ text: `Subiendo ${files.length} imagen(es) a la galería...`, error: false });
    try {
      const uploaded = [];
      for (const file of files) {
        const url = await uploadSingleImage(file);
        uploaded.push({
          url,
          alt: `${formData.name} - galería Indus3`
        });
      }
      setFormData((prev) => ({
        ...prev,
        gallery: [...prev.gallery, ...uploaded]
      }));
      setStatus({ text: `${uploaded.length} imagen(es) añadidas a la galería.`, error: false });
    } catch (err) {
      setStatus({ text: 'Error subiendo galería: ' + err.message, error: true });
    } finally {
      setUploadingGallery(false);
      e.target.value = '';
    }
  };

  const handleAddGalleryUrl = () => {
    const url = galleryUrlInput.trim();
    if (!url) return;
    setFormData((prev) => ({
      ...prev,
      gallery: [...prev.gallery, { url, alt: `${prev.name || 'Artista'} - galería Indus3` }]
    }));
    setGalleryUrlInput('');
  };

  // Subida de video por fragmentos de 2 MB
  const handleVideoFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoFile(file);
    extractVideoThumb(file, videoThumbSecond);
  };

  const handleUploadVideoChunked = async () => {
    if (!videoFile) return;
    setVideoUploading(true);
    setVideoProgress(0);
    setStatus({ text: 'Subiendo video por fragmentos al servidor...', error: false });

    const CHUNK_SIZE = 2 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(videoFile.size / CHUNK_SIZE));
    const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    try {
      for (let i = 0; i < totalChunks; i++) {
        const chunk = videoFile.slice(i * CHUNK_SIZE, Math.min(videoFile.size, (i + 1) * CHUNK_SIZE));
        const fd = new FormData();
        fd.append('chunk', chunk, videoFile.name);
        fd.append('upload_id', uploadId);
        fd.append('chunk_index', String(i));
        fd.append('total_chunks', String(totalChunks));
        fd.append('file_name', videoFile.name);
        fd.append('orientacion', formData.videoOrientation);
        if (i === totalChunks - 1 && videoThumbPreview) {
          fd.append('poster_base64', videoThumbPreview);
        }

        const res = await fetch('https://api.indus3pro.com/biografias/subir_video.php', {
          method: 'POST',
          headers: { Authorization: `Bearer ${getToken()}` },
          body: fd
        });
        const data = await res.json();
        if (!data.success) {
          throw new Error(data.message || 'Error en fragmento de video');
        }
        setVideoProgress(Math.round(((i + 1) / totalChunks) * 100));

        if (i === totalChunks - 1 && data.url) {
          setFormData((prev) => ({
            ...prev,
            instagramReelVideo: data.url,
            videoPoster: data.poster_url || prev.videoPoster
          }));
          setVideoFile(null);
          if (videoInputRef.current) videoInputRef.current.value = '';
          setStatus({ text: '¡Video subido y vinculado con éxito!', error: false });
        }
      }
    } catch (err) {
      setStatus({ text: 'Error al subir video: ' + err.message, error: true });
    } finally {
      setVideoUploading(false);
    }
  };

  // Géneros tipo chips
  const toggleGenre = (g) => {
    setFormData((prev) => {
      const exists = prev.genre.includes(g);
      return {
        ...prev,
        genre: exists ? prev.genre.filter((item) => item !== g) : [...prev.genre, g]
      };
    });
  };

  const handleAddCustomGenre = (e) => {
    if (e) e.preventDefault();
    const g = customGenre.trim();
    if (!g) return;
    if (!formData.genre.includes(g)) {
      setFormData((prev) => ({ ...prev, genre: [...prev.genre, g] }));
    }
    setCustomGenre('');
  };

  // Premios rápidos
  const handleAddAward = () => {
    const a = customAward.trim();
    if (!a) return;
    setFormData((prev) => ({ ...prev, awards: [...prev.awards, a] }));
    setCustomAward('');
  };

  // Pegar bloque de FAQs (detecta líneas con "¿...?" como pregunta y los párrafos siguientes como respuesta)
  const handleParseBulkFaq = () => {
    const lines = bulkFaqText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = [];
    let currentQ = null;
    let currentA = [];

    for (const line of lines) {
      if (line.startsWith('¿') && line.endsWith('?')) {
        if (currentQ && currentA.length > 0) {
          parsed.push({ question: currentQ, answer: currentA.join(' ') });
        }
        currentQ = line;
        currentA = [];
      } else if (currentQ) {
        currentA.push(line);
      }
    }
    if (currentQ && currentA.length > 0) {
      parsed.push({ question: currentQ, answer: currentA.join(' ') });
    }

    if (parsed.length === 0) {
      alert('No se detectaron preguntas con formato "¿Pregunta?" seguidas de su respuesta.');
      return;
    }

    setFormData((prev) => ({ ...prev, faqs: [...prev.faqs, ...parsed] }));
    setBulkFaqText('');
    setShowBulkFaq(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalSlug = (formData.id || slugify(formData.name)).trim();
    if (!formData.name.trim() || !finalSlug) {
      setStatus({ text: 'El nombre y el slug son obligatorios.', error: true });
      return;
    }

    setSaving(true);
    setStatus({ text: 'Guardando biografía...', error: false });

    const payload = {
      id: finalSlug,
      type: formData.type,
      name: formData.name.trim(),
      realName: formData.realName.trim(),
      jobTitle: formData.jobTitle || JOB_TITLE[0],
      seoTitle: formData.seoTitle.trim(),
      seoDescription: formData.seoDescription.trim(),
      description: formData.description
        .split('\n')
        .map((p) => p.trim())
        .filter(Boolean),
      squareImg: formData.squareImg.trim(),
      bannerImg: formData.bannerImg.trim(),
      foundingLocation: formData.foundingLocation.trim(),
      foundingDate: formData.foundingDate.trim(),
      genre: formData.genre.filter(Boolean),
      members: formData.members.filter((m) => m.name?.trim()),
      awards: formData.awards.map((a) => a.trim()).filter(Boolean),
      idSpotify: formData.idSpotify.trim(),
      showSpotify: Boolean(formData.showSpotify),
      cancionesMasEscuchadas: formData.cancionesText
        .split('\n')
        .map((s) => s.replace(/^\d+[\.\)\-]\s*/, '').trim())
        .filter(Boolean),
      instagramReelId: formData.instagramReelId.trim(),
      instagramReelVideo: formData.instagramReelVideo.trim(),
      videoOrientation: formData.videoOrientation || 'vertical',
      videoPoster: formData.videoPoster.trim(),
      gallery: formData.gallery.filter((img) => img.url?.trim()),
      faqs: formData.faqs.filter((f) => f.question?.trim() && f.answer?.trim()),
      relatedEventUrl: formData.relatedEventUrl,
      relatedEventName: formData.relatedEventName,
      status: formData.status || 'publicado'
    };

    try {
      const response = await fetch('https://api.indus3pro.com/biografias/save-bio.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (data.success) {
        setStatus({ text: '¡Biografía guardada con éxito!', error: false });
        if (onSuccess) onSuccess();
      } else {
        setStatus({ text: 'Error al guardar: ' + (data.message || 'Respuesta inválida'), error: true });
      }
    } catch (error) {
      console.error(error);
      setStatus({ text: 'Error de conexión con el servidor.', error: true });
    } finally {
      setSaving(false);
    }
  };

  const paragraphCount = formData.description
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean).length;

  const isGroupType =
    formData.type === 'banda' ||
    formData.type === 'duo' ||
    formData.jobTitle === 'Banda' ||
    formData.jobTitle === 'Duo';

  const allGenreOptions = Array.from(new Set([...GENRE, ...formData.genre]));

  return (
    <div className="bio-admin-wrap">
      <form className="bio-admin-form" onSubmit={handleSubmit}>
        {/* ===================== 1. IDENTIDAD (OBLIGATORIO) ===================== */}
        <section className="bf-card bf-required">
          <div className="bf-card-head">
            <div>
              <h2>1. Identidad y Foto</h2>
              <p>Lo mínimo necesario para crear la página de biografía.</p>
            </div>
            <span className="bf-pill bf-pill-req">Obligatorio</span>
          </div>

          <div className="bf-identity-grid">
            <div className="bf-avatar-col">
              <div className="bf-avatar-preview">
                {formData.squareImg ? (
                  <img src={formData.squareImg} alt={formData.name || 'Preview'} />
                ) : (
                  <span>Foto 1:1</span>
                )}
              </div>
              <label className="bf-btn-sm bf-btn-primary">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleProfileUpload}
                  style={{ display: 'none' }}
                  disabled={uploadingProfile}
                />
                {uploadingProfile ? 'Subiendo...' : '📁 Subir Foto'}
              </label>
            </div>

            <div className="bf-fields-col">
              <div className="bf-grid-2">
                <div className="bf-field">
                  <label>Nombre Artístico *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleNameChange}
                    placeholder="Ej: Farruko"
                    required
                  />
                </div>
                <div className="bf-field">
                  <label>Slug URL (/biografias/...)</label>
                  <input
                    type="text"
                    name="id"
                    value={formData.id}
                    onChange={handleChange}
                    placeholder="farruko"
                    required
                  />
                </div>
              </div>

              <div className="bf-grid-3">
                <div className="bf-field">
                  <label>Tipo</label>
                  <select name="type" value={formData.type} onChange={handleChange}>
                    {TYPE.map((t) => (
                      <option key={t} value={t}>
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="bf-field">
                  <label>Etiqueta / Rol</label>
                  <select name="jobTitle" value={formData.jobTitle} onChange={handleChange}>
                    {JOB_TITLE.map((jt) => (
                      <option key={jt} value={jt}>
                        {jt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="bf-field">
                  <label>Estado</label>
                  <select name="status" value={formData.status} onChange={handleChange}>
                    <option value="publicado">🟢 Publicado</option>
                    <option value="draft">📝 Borrador</option>
                  </select>
                </div>
              </div>

              <div className="bf-grid-2">
                <div className="bf-field">
                  <label>URL de Foto Cuadrada (opcional si subiste archivo)</label>
                  <input
                    type="text"
                    name="squareImg"
                    value={formData.squareImg}
                    onChange={handleChange}
                    placeholder="https://..."
                  />
                </div>
                <div className="bf-field">
                  <label>Evento Relacionado (Opcional)</label>
                  <select
                    value={formData.relatedEventUrl}
                    onChange={(e) => {
                      const url = e.target.value;
                      const eventName = e.target.options[e.target.selectedIndex].text;
                      setFormData((prev) => ({
                        ...prev,
                        relatedEventUrl: url,
                        relatedEventName: url === '' ? '' : eventName
                      }));
                    }}
                  >
                    <option value="">Ninguno</option>
                    {eventos.map((ev) => (
                      <option key={ev.id} value={`/eventos/${ev.id}`}>
                        {ev.nombreEvento}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===================== 2. BIOGRAFÍA (OBLIGATORIO) ===================== */}
        <section className="bf-card bf-required">
          <div className="bf-card-head">
            <div>
              <h2>2. Biografía</h2>
              <p>Pega los párrafos separados por Enter ({paragraphCount} párrafo{paragraphCount === 1 ? '' : 's'} detectado{paragraphCount === 1 ? '' : 's'}).</p>
            </div>
            <span className="bf-pill bf-pill-req">Obligatorio</span>
          </div>

          <div className="bf-field">
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows={7}
              placeholder="Pega aquí los párrafos de la biografía..."
              required
            />
          </div>

          <div style={{ marginTop: '12px' }}>
            <button
              type="button"
              className="bf-link-btn"
              onClick={() => setShowSeoFields((v) => !v)}
            >
              {showSeoFields ? '▾ Ocultar SEO personalizado' : '▸ Personalizar Título y Meta Descripción SEO (opcional — se generan solos)'}
            </button>
            {showSeoFields && (
              <div className="bf-grid-2" style={{ marginTop: '12px' }}>
                <div className="bf-field">
                  <label>Título SEO (Meta Title)</label>
                  <input
                    type="text"
                    name="seoTitle"
                    value={formData.seoTitle}
                    onChange={handleChange}
                    placeholder={`${formData.name || 'Artista'}: Biografía, Canciones Populares y Origen | Indus3`}
                  />
                </div>
                <div className="bf-field">
                  <label>Meta Descripción SEO (140–155 caracteres)</label>
                  <input
                    type="text"
                    name="seoDescription"
                    value={formData.seoDescription}
                    onChange={handleChange}
                    placeholder="Si se deja vacío, se toma automáticamente del primer párrafo."
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ===================== 3. FICHA RÁPIDA (OPCIONAL) ===================== */}
        <section className="bf-card">
          <div className="bf-card-head">
            <div>
              <h2>3. Ficha Rápida</h2>
              <p>Cualquier campo que dejes vacío simplemente no se mostrará en la página.</p>
            </div>
            <span className="bf-pill bf-pill-opt">Opcional</span>
          </div>

          <div className="bf-grid-3">
            <div className="bf-field">
              <label>Nombre Real</label>
              <input
                type="text"
                name="realName"
                value={formData.realName}
                onChange={handleChange}
                placeholder="Ej: Carlos Efrén Reyes Rosado"
              />
            </div>
            <div className="bf-field">
              <label>{isGroupType ? 'Año de Fundación' : 'Inicio de Carrera'}</label>
              <input
                type="text"
                name="foundingDate"
                value={formData.foundingDate}
                onChange={handleChange}
                placeholder="Ej: 2009"
              />
            </div>
            <div className="bf-field">
              <label>Origen</label>
              <input
                type="text"
                name="foundingLocation"
                value={formData.foundingLocation}
                onChange={handleChange}
                placeholder="Ej: Bayamón, Puerto Rico"
              />
            </div>
          </div>

          {/* Géneros tipo chips */}
          <div className="bf-field" style={{ marginTop: '16px' }}>
            <label>Géneros Musicales (haz clic para seleccionar o agrega uno nuevo)</label>
            <div className="bf-chips-wrap">
              {allGenreOptions.map((g) => {
                const active = formData.genre.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    className={`bf-chip ${active ? 'bf-chip-active' : ''}`}
                    onClick={() => toggleGenre(g)}
                  >
                    {active ? '✓ ' : '+ '}
                    {g}
                  </button>
                );
              })}
            </div>
            <div className="bf-inline-add">
              <input
                type="text"
                value={customGenre}
                onChange={(e) => setCustomGenre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCustomGenre(e);
                }}
                placeholder="Otro género (ej: Afrobeats, Merenguetón)..."
              />
              <button type="button" className="bf-btn-sm" onClick={handleAddCustomGenre}>
                + Agregar Género
              </button>
            </div>
          </div>

          {/* Integrantes si es dúo o banda */}
          {(isGroupType || formData.members.length > 0) && (
            <div className="bf-subbox">
              <div className="bf-subbox-head">
                <label>Integrantes</label>
                <button
                  type="button"
                  className="bf-btn-sm"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      members: [...prev.members, { name: '', rol: ROL[0] }]
                    }))
                  }
                >
                  + Añadir Integrante
                </button>
              </div>
              {formData.members.map((member, index) => (
                <div key={index} className="bf-inline-row">
                  <input
                    type="text"
                    value={member.name}
                    placeholder="Nombre del integrante"
                    onChange={(e) => {
                      const next = [...formData.members];
                      next[index] = { ...next[index], name: e.target.value };
                      setFormData((prev) => ({ ...prev, members: next }));
                    }}
                  />
                  <select
                    value={member.rol}
                    onChange={(e) => {
                      const next = [...formData.members];
                      next[index] = { ...next[index], rol: e.target.value };
                      setFormData((prev) => ({ ...prev, members: next }));
                    }}
                  >
                    {ROL.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="bf-btn-danger"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        members: prev.members.filter((_, i) => i !== index)
                      }))
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Premios opcionales */}
          <div className="bf-subbox">
            <label>Premios / Reconocimientos (Opcional)</label>
            <div className="bf-inline-add" style={{ marginTop: '6px' }}>
              <input
                type="text"
                value={customAward}
                onChange={(e) => setCustomAward(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddAward();
                  }
                }}
                placeholder="Ej: 2 Premios Grammy Latinos"
              />
              <button type="button" className="bf-btn-sm" onClick={handleAddAward}>
                + Añadir Premio
              </button>
            </div>
            {formData.awards.length > 0 && (
              <div className="bf-chips-wrap" style={{ marginTop: '8px' }}>
                {formData.awards.map((aw, idx) => (
                  <span key={idx} className="bf-chip bf-chip-active">
                    🏆 {aw}{' '}
                    <button
                      type="button"
                      className="bf-chip-x"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          awards: prev.awards.filter((_, i) => i !== idx)
                        }))
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ===================== 4. CANCIONES, VIDEO Y GALERÍA ===================== */}
        <section className="bf-card">
          <div className="bf-card-head">
            <div>
              <h2>4. Canciones, Video y Galería de Imágenes</h2>
              <p>Todos estos bloques son opcionales y se adaptan automáticamente al diseño responsivo.</p>
            </div>
            <span className="bf-pill bf-pill-opt">Opcional</span>
          </div>

          <div className="bf-grid-2">
            {/* 4A. Top Canciones */}
            <div className="bf-panel">
              <h3>🎵 Canciones Más Populares</h3>
              <p className="bf-help">Escribe o pega 1 canción por línea (ej. las 5 canciones oficiales).</p>
              <textarea
                name="cancionesText"
                value={formData.cancionesText}
                onChange={handleChange}
                rows={6}
                placeholder={'Pepas\nCalma (Remix)\nDiles\n6 AM\nChillax'}
              />

              <label className="bf-toggle-row">
                <input
                  type="checkbox"
                  name="showSpotify"
                  checked={formData.showSpotify}
                  onChange={handleChange}
                />
                <span>Mostrar reproductor embebido de Spotify</span>
              </label>

              {formData.showSpotify && (
                <div className="bf-field" style={{ marginTop: '8px' }}>
                  <label>Spotify Artist ID</label>
                  <input
                    type="text"
                    name="idSpotify"
                    value={formData.idSpotify}
                    onChange={handleChange}
                    placeholder="Ej: 329e4yvIujISKGKz1BZZbO"
                  />
                </div>
              )}
            </div>

            {/* 4B. Video / Reel */}
            <div className="bf-panel">
              <h3>🎬 Video o Reel de Instagram</h3>
              <p className="bf-help">Elige el formato para que se vea perfecto en PC, Tablet y Mobile:</p>

              <div className="bf-orient-group">
                {[
                  { id: 'vertical', label: '📱 Vertical (9:16)' },
                  { id: 'square', label: '🟦 Cuadrado (1:1)' },
                  { id: 'horizontal', label: '📺 Horizontal (16:9)' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`bf-orient-btn ${formData.videoOrientation === opt.id ? 'active' : ''}`}
                    onClick={() => setFormData((prev) => ({ ...prev, videoOrientation: opt.id }))}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="bf-field" style={{ marginTop: '10px' }}>
                <label>Subir Video MP4 desde tu PC (por fragmentos de 2 MB)</label>
                <div className="bf-inline-add">
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={handleVideoFileChange}
                  />
                </div>
                {videoFile && (
                  <div className="bf-video-preview-box">
                    <div className="bf-inline-row" style={{ alignItems: 'center' }}>
                      <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>Miniatura (seg):</span>
                      <input
                        type="number"
                        min="0"
                        value={videoThumbSecond}
                        onChange={(e) => {
                          const s = Math.max(0, Number(e.target.value) || 0);
                          setVideoThumbSecond(s);
                          extractVideoThumb(videoFile, s);
                        }}
                        style={{ width: '70px' }}
                      />
                      <button
                        type="button"
                        className="bf-btn-sm bf-btn-primary"
                        disabled={videoUploading}
                        onClick={handleUploadVideoChunked}
                      >
                        {videoUploading ? `⏳ ${videoProgress}%` : '⬆️ Subir Video'}
                      </button>
                    </div>
                    {videoThumbPreview && (
                      <img
                        src={videoThumbPreview}
                        alt="Miniatura"
                        style={{ maxHeight: '90px', borderRadius: '6px', marginTop: '8px' }}
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="bf-field" style={{ marginTop: '10px' }}>
                <label>URL Video MP4 o Link de YouTube (normal o Short)</label>
                <input
                  type="text"
                  name="instagramReelVideo"
                  value={formData.instagramReelVideo}
                  onChange={(e) => {
                    const val = e.target.value;
                    const isYt = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/|live\/))/i.test(val);
                    setFormData((prev) => ({
                      ...prev,
                      instagramReelVideo: val,
                      ...(isYt ? { videoOrientation: val.includes('/shorts/') ? 'vertical' : 'horizontal' } : {})
                    }));
                  }}
                  placeholder="https://youtube.com/watch?v=... o https://youtube.com/shorts/... o MP4"
                />
              </div>

              <div className="bf-field" style={{ marginTop: '8px' }}>
                <label>o Instagram Reel ID (alternativo)</label>
                <input
                  type="text"
                  name="instagramReelId"
                  value={formData.instagramReelId}
                  onChange={handleChange}
                  placeholder="Ej: DWy3bQTkXWJ"
                />
              </div>
            </div>
          </div>

          {/* 4C. Galería de Imágenes */}
          <div className="bf-panel" style={{ marginTop: '16px' }}>
            <div className="bf-subbox-head">
              <div>
                <h3>🖼️ Galería de Imágenes ({formData.gallery.length})</h3>
                <p className="bf-help">Sube varias fotos a la vez o agrega URLs. Se mostrarán en una galería con vista ampliada (lightbox).</p>
              </div>
              <label className="bf-btn-sm bf-btn-primary">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleGalleryFilesUpload}
                  style={{ display: 'none' }}
                  disabled={uploadingGallery}
                />
                {uploadingGallery ? '⏳ Subiendo...' : '📁 Subir Fotos'}
              </label>
            </div>

            <div className="bf-inline-add" style={{ marginTop: '10px' }}>
              <input
                type="url"
                value={galleryUrlInput}
                onChange={(e) => setGalleryUrlInput(e.target.value)}
                placeholder="O pegar URL directa de una imagen (https://...)"
              />
              <button type="button" className="bf-btn-sm" onClick={handleAddGalleryUrl}>
                + Añadir URL
              </button>
            </div>

            {formData.gallery.length > 0 && (
              <div className="bf-gallery-grid">
                {formData.gallery.map((img, idx) => (
                  <div key={idx} className="bf-gallery-item">
                    <img src={img.url} alt={img.alt || 'Galería'} />
                    <input
                      type="text"
                      value={img.alt || ''}
                      placeholder="Texto alt (SEO)"
                      onChange={(e) => {
                        const next = [...formData.gallery];
                        next[idx] = { ...next[idx], alt: e.target.value };
                        setFormData((prev) => ({ ...prev, gallery: next }));
                      }}
                    />
                    <button
                      type="button"
                      className="bf-gallery-del"
                      title="Eliminar imagen"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          gallery: prev.gallery.filter((_, i) => i !== idx)
                        }))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ===================== 5. PREGUNTAS FRECUENTES (FAQ SEO) ===================== */}
        <section className="bf-card bf-seo-card">
          <div className="bf-card-head">
            <div>
              <h2>5. Preguntas Frecuentes (FAQ · SEO Google)</h2>
              <p>Genera acordeón interactivo + Schema JSON-LD <code>FAQPage</code> automáticamente.</p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="bf-btn-sm"
                onClick={() => setShowBulkFaq((v) => !v)}
              >
                📋 Pegar bloque
              </button>
              <button
                type="button"
                className="bf-btn-sm bf-btn-green"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    faqs: [...prev.faqs, { question: '', answer: '' }]
                  }))
                }
              >
                + Agregar Pregunta
              </button>
            </div>
          </div>

          {showBulkFaq && (
            <div className="bf-subbox" style={{ marginBottom: '12px' }}>
              <label>Pega aquí las preguntas (con signos ¿...?) y sus respuestas debajo:</label>
              <textarea
                rows={6}
                value={bulkFaqText}
                onChange={(e) => setBulkFaqText(e.target.value)}
                placeholder={'¿Cuál es el nombre real de Farruko?\nSu nombre real es Carlos Efrén Reyes Rosado...\n\n¿De dónde es Farruko?\nNació en Bayamón, Puerto Rico...'}
                style={{ marginTop: '6px' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button type="button" className="bf-btn-sm" onClick={() => setShowBulkFaq(false)}>
                  Cancelar
                </button>
                <button type="button" className="bf-btn-sm bf-btn-green" onClick={handleParseBulkFaq}>
                  ✨ Detectar y Agregar FAQs
                </button>
              </div>
            </div>
          )}

          {formData.faqs.length === 0 ? (
            <p className="bf-help">Aún no hay preguntas frecuentes. Puedes agregarlas una por una o usar "📋 Pegar bloque".</p>
          ) : (
            <div className="bf-faq-list">
              {formData.faqs.map((faq, idx) => (
                <div key={idx} className="bf-faq-row">
                  <div className="bf-faq-row-head">
                    <span>Pregunta #{idx + 1}</span>
                    <button
                      type="button"
                      className="bf-btn-danger"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          faqs: prev.faqs.filter((_, i) => i !== idx)
                        }))
                      }
                    >
                      Eliminar
                    </button>
                  </div>
                  <input
                    type="text"
                    value={faq.question}
                    placeholder="¿Cuál es el nombre real de...?"
                    onChange={(e) => {
                      const next = [...formData.faqs];
                      next[idx] = { ...next[idx], question: e.target.value };
                      setFormData((prev) => ({ ...prev, faqs: next }));
                    }}
                  />
                  <textarea
                    rows={2}
                    value={faq.answer}
                    placeholder="Respuesta clara y concisa..."
                    onChange={(e) => {
                      const next = [...formData.faqs];
                      next[idx] = { ...next[idx], answer: e.target.value };
                      setFormData((prev) => ({ ...prev, faqs: next }));
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ===================== ACCIÓN FINAL ===================== */}
        <div className="bf-submit-bar">
          {status.text && (
            <div className={`bf-status ${status.error ? 'bf-status-err' : 'bf-status-ok'}`}>
              {status.text}
            </div>
          )}
          <button type="submit" className="bf-submit-btn" disabled={saving || videoUploading}>
            {saving ? '⏳ Guardando en Base de Datos...' : '💾 Guardar Biografía'}
          </button>
        </div>
      </form>

      <style>{`
        .bio-admin-wrap {
          max-width: 960px;
          margin: 0 auto;
          color: #f1f5f9;
        }
        .bio-admin-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .bf-card {
          background: #111827;
          border: 1px solid #1f2937;
          border-radius: 14px;
          padding: 22px;
        }
        .bf-required {
          border-color: rgba(59, 130, 246, 0.35);
        }
        .bf-seo-card {
          border-color: rgba(16, 185, 129, 0.35);
        }
        .bf-card-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 16px;
          padding-bottom: 12px;
          border-bottom: 1px solid rgba(255,255,255,0.07);
        }
        .bf-card-head h2 {
          margin: 0;
          font-size: 1.15rem;
          color: #f8fafc;
        }
        .bf-card-head p {
          margin: 4px 0 0;
          font-size: 0.82rem;
          color: #94a3b8;
        }
        .bf-pill {
          font-size: 0.72rem;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          white-space: nowrap;
        }
        .bf-pill-req { background: #1d4ed8; color: #fff; }
        .bf-pill-opt { background: #1e293b; color: #94a3b8; border: 1px solid #334155; }

        .bf-identity-grid {
          display: grid;
          grid-template-columns: 120px 1fr;
          gap: 20px;
          align-items: start;
        }
        .bf-avatar-col {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
        }
        .bf-avatar-preview {
          width: 104px;
          height: 104px;
          border-radius: 50%;
          overflow: hidden;
          background: #0f172a;
          border: 2px dashed #3b82f6;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #64748b;
          font-size: 0.8rem;
        }
        .bf-avatar-preview img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .bf-fields-col {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .bf-grid-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
        }
        .bf-grid-3 {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 14px;
        }
        .bf-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .bf-field label {
          font-size: 0.82rem;
          font-weight: 600;
          color: #cbd5e1;
        }
        .bio-admin-wrap input[type="text"],
        .bio-admin-wrap input[type="url"],
        .bio-admin-wrap input[type="number"],
        .bio-admin-wrap select,
        .bio-admin-wrap textarea {
          background: #0f172a;
          border: 1px solid #334155;
          color: #f8fafc;
          padding: 10px 12px;
          border-radius: 8px;
          font-family: inherit;
          font-size: 0.9rem;
          width: 100%;
          box-sizing: border-box;
        }
        .bio-admin-wrap input:focus,
        .bio-admin-wrap select:focus,
        .bio-admin-wrap textarea:focus {
          border-color: #3b82f6;
          outline: none;
        }
        .bf-chips-wrap {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .bf-chip {
          background: #0f172a;
          border: 1px solid #334155;
          color: #cbd5e1;
          padding: 5px 12px;
          border-radius: 999px;
          font-size: 0.8rem;
          cursor: pointer;
          transition: all 0.15s;
        }
        .bf-chip:hover { border-color: #60a5fa; }
        .bf-chip-active {
          background: rgba(37, 99, 235, 0.25);
          border-color: #3b82f6;
          color: #93c5fd;
          font-weight: 600;
        }
        .bf-chip-x {
          background: none;
          border: none;
          color: #f87171;
          cursor: pointer;
          font-weight: 700;
          margin-left: 4px;
        }
        .bf-inline-add, .bf-inline-row {
          display: flex;
          gap: 8px;
          margin-top: 8px;
        }
        .bf-inline-add input, .bf-inline-row input { flex: 1; }
        .bf-btn-sm {
          background: #1e293b;
          border: 1px solid #334155;
          color: #e2e8f0;
          padding: 8px 12px;
          border-radius: 8px;
          font-size: 0.82rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .bf-btn-sm:hover { background: #334155; }
        .bf-btn-primary { background: #2563eb; border-color: #2563eb; color: #fff; }
        .bf-btn-primary:hover { background: #1d4ed8; }
        .bf-btn-green { background: #059669; border-color: #059669; color: #fff; }
        .bf-btn-green:hover { background: #047857; }
        .bf-btn-danger {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.4);
          color: #fca5a5;
          padding: 4px 10px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 0.8rem;
        }
        .bf-link-btn {
          background: none;
          border: none;
          color: #60a5fa;
          cursor: pointer;
          font-size: 0.82rem;
          padding: 0;
        }
        .bf-subbox {
          margin-top: 16px;
          padding: 12px;
          background: rgba(15, 23, 42, 0.6);
          border: 1px solid #1e293b;
          border-radius: 10px;
        }
        .bf-subbox-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
        }
        .bf-panel {
          background: rgba(15, 23, 42, 0.55);
          border: 1px solid #1e293b;
          border-radius: 10px;
          padding: 16px;
        }
        .bf-panel h3 {
          margin: 0 0 4px;
          font-size: 0.98rem;
          color: #f8fafc;
        }
        .bf-help {
          margin: 0 0 10px;
          font-size: 0.78rem;
          color: #94a3b8;
        }
        .bf-toggle-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 12px;
          font-size: 0.84rem;
          color: #cbd5e1;
          cursor: pointer;
        }
        .bf-toggle-row input { width: auto; }
        .bf-orient-group {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 6px;
        }
        .bf-orient-btn {
          background: #0f172a;
          border: 1px solid #334155;
          color: #cbd5e1;
          padding: 8px 6px;
          border-radius: 8px;
          font-size: 0.78rem;
          cursor: pointer;
          font-weight: 600;
        }
        .bf-orient-btn.active {
          background: rgba(37, 99, 235, 0.25);
          border-color: #3b82f6;
          color: #93c5fd;
        }
        .bf-video-preview-box {
          margin-top: 8px;
          padding: 10px;
          background: #0b1120;
          border-radius: 8px;
          border: 1px solid #1e293b;
        }
        .bf-gallery-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
          gap: 12px;
          margin-top: 14px;
        }
        .bf-gallery-item {
          position: relative;
          background: #0f172a;
          border: 1px solid #334155;
          border-radius: 8px;
          padding: 6px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .bf-gallery-item img {
          width: 100%;
          aspect-ratio: 4/3;
          object-fit: cover;
          border-radius: 6px;
        }
        .bf-gallery-item input {
          font-size: 0.75rem !important;
          padding: 5px 7px !important;
        }
        .bf-gallery-del {
          position: absolute;
          top: 10px;
          right: 10px;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: rgba(239, 68, 68, 0.9);
          color: #fff;
          border: none;
          cursor: pointer;
          font-weight: 700;
        }
        .bf-faq-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .bf-faq-row {
          background: #0f172a;
          border: 1px solid #1e293b;
          border-radius: 10px;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .bf-faq-row-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.8rem;
          color: #6ee7b7;
          font-weight: 600;
        }
        .bf-submit-bar {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .bf-status {
          padding: 10px 14px;
          border-radius: 8px;
          font-size: 0.88rem;
          font-weight: 600;
        }
        .bf-status-ok { background: rgba(16, 185, 129, 0.15); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.4); }
        .bf-status-err { background: rgba(239, 68, 68, 0.15); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.4); }
        .bf-submit-btn {
          width: 100%;
          background: linear-gradient(90deg, #2563eb, #3b82f6);
          color: #fff;
          border: none;
          padding: 15px;
          border-radius: 12px;
          font-size: 1rem;
          font-weight: 700;
          cursor: pointer;
        }
        .bf-submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        @media (max-width: 768px) {
          .bf-identity-grid, .bf-grid-2, .bf-grid-3 {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};

export default BioForm;
