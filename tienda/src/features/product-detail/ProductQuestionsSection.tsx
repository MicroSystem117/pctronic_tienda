import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  HelpCircle,
  LogIn,
  MessageCircleQuestion,
  MessageSquare,
  Radio,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { storeApi, type AuthSessionResponse } from '../../shared/api/client';
import type { ProductDetail, ProductQuestion } from '../../shared/api/contracts';
import { useCustomerAuth } from '../../shared/auth/CustomerAuthContext';

interface ProductQuestionsSectionProps {
  readonly product: ProductDetail;
  readonly companyPhone?: string;
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('es-VE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export function ProductQuestionsSection({ product, companyPhone }: ProductQuestionsSectionProps) {
  const { user, accessToken, login, register } = useCustomerAuth();

  const [questions, setQuestions] = useState<readonly ProductQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(false);

  // Formulario
  const [questionText, setQuestionText] = useState('');
  const [contact, setContact] = useState(user?.phone || user?.email || '');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal de autenticación previa al envío
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authFullName, setAuthFullName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Auto-completar contacto si el usuario inicia sesión
  useEffect(() => {
    if (user && !contact) {
      setContact(user.phone || user.email);
    }
  }, [user, contact]);

  // Cerrar modal al pulsar Escape
  useEffect(() => {
    if (!showAuthModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !authBusy) setShowAuthModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAuthModal, authBusy]);

  // Carga inicial y suscripción SSE en tiempo real
  useEffect(() => {
    let cancelled = false;

    // 1. Carga inicial vía REST
    storeApi
      .productQuestions(product.slug)
      .then((res) => {
        if (!cancelled) setQuestions(res.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // 2. Conexión en tiempo real Server-Sent Events (SSE)
    const streamUrl = storeApi.productQuestionsStreamUrl(product.slug);
    let es: EventSource | null = null;

    try {
      es = new EventSource(streamUrl);
      es.addEventListener('open', () => {
        if (!cancelled) setIsLiveConnected(true);
      });
      es.addEventListener('questions', (event) => {
        if (cancelled) return;
        try {
          const fresh = JSON.parse(event.data) as ProductQuestion[];
          setQuestions(fresh);
        } catch {
          // ignore parsing error
        }
      });
      es.addEventListener('error', () => {
        if (!cancelled) setIsLiveConnected(false);
      });
    } catch {
      setIsLiveConnected(false);
    }

    return () => {
      cancelled = true;
      if (es) {
        es.close();
      }
    };
  }, [product.slug]);

  const sendQuestion = async (
    qText: string,
    token: string,
    authorName: string,
    contactInfo: string | null,
  ) => {
    setSubmitting(true);
    try {
      await storeApi.askProductQuestion(
        product.slug,
        {
          author_name: authorName,
          contact: contactInfo,
          question: qText,
        },
        token,
      );

      setQuestionText('');
      setFeedback({
        type: 'success',
        message: '¡Pregunta enviada! Nuestro equipo en SVA la responderá en breve y aparecerá aquí.',
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo enviar la consulta',
      });
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const trimmedQ = questionText.trim();
    if (trimmedQ.length < 5) {
      setFeedback({ type: 'error', message: 'Escribe una pregunta de al menos 5 caracteres' });
      return;
    }

    // Si NO está autenticado, abrimos el modal de identificación conservando el texto
    if (!user || !accessToken) {
      setAuthPhone(contact.trim() || '');
      setAuthError(null);
      setShowAuthModal(true);
      return;
    }

    // Si está autenticado, enviamos inmediatamente
    await sendQuestion(
      trimmedQ,
      accessToken,
      user.full_name,
      contact.trim() || user.phone || user.email || null,
    );
  };

  const handleAuthModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);

    try {
      let session: AuthSessionResponse;
      if (authMode === 'login') {
        session = await login(authEmail.trim(), authPassword);
      } else {
        session = await register({
          full_name: authFullName.trim(),
          phone: authPhone.trim(),
          email: authEmail.trim(),
          password: authPassword,
        });
      }

      setShowAuthModal(false);

      // Enviar la pregunta automáticamente tras autenticar con éxito
      await sendQuestion(
        questionText.trim(),
        session.access_token,
        session.user.full_name,
        authPhone.trim() || session.user.phone || session.user.email || null,
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No pudimos verificar tu cuenta');
    } finally {
      setAuthBusy(false);
    }
  };

  const whatsappMessage = encodeURIComponent(
    `Hola PC TRONIC, tengo una duda sobre ${product.name} (SKU: ${product.sku}): `,
  );
  const cleanPhone = (companyPhone ?? '').replace(/\D+/g, '');
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${whatsappMessage}`
    : `https://wa.me/?text=${whatsappMessage}`;

  return (
    <section
      aria-label="Preguntas sobre el producto"
      style={{
        marginTop: 48,
        paddingTop: 36,
        borderTop: '1px solid var(--color-border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0 }}>
              <MessageCircleQuestion size={14} /> Atención en Mostrador &amp; CRM
            </span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px',
                background: isLiveConnected ? 'rgba(22, 163, 74, 0.12)' : 'rgba(100, 116, 139, 0.12)',
                color: isLiveConnected ? 'var(--color-success)' : 'var(--color-text-muted)',
              }}
              title={isLiveConnected ? 'Canal en tiempo real conectado con asesores' : 'Modo estándar'}
            >
              <Radio size={11} className={isLiveConnected ? 'live-ping' : ''} />
              {isLiveConnected ? 'En vivo' : 'Sincronizado'}
            </span>
          </div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0 }}>
            Preguntas sobre este producto
          </h2>
        </div>

        {companyPhone && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--outline btn--sm"
            style={{ borderRadius: 999 }}
          >
            ¿Urgencia? Preguntar por WhatsApp →
          </a>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24 }}>
        {/* Formulario para preguntar: Siempre disponible para escribir */}
        <form
          onSubmit={handleSubmit}
          className="panel-card"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 16,
            padding: 20,
            display: 'grid',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <HelpCircle size={18} style={{ color: 'var(--color-brand-primary)' }} />
              <strong style={{ fontSize: '0.98rem' }}>Haz una pregunta al equipo técnico de PC TRONIC</strong>
            </div>
            {user ? (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.8rem',
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'rgba(37, 99, 235, 0.08)',
                  color: 'var(--color-brand-primary)',
                  fontWeight: 600,
                }}
              >
                <UserCheck size={14} />
                <span>Preguntando como: <strong>{user.full_name}</strong></span>
              </div>
            ) : (
              <span
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--color-text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <LogIn size={13} /> Identificación al enviar
              </span>
            )}
          </div>

          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
              ¿Qué necesitas saber? (Compatibilidad, puertos, garantía, entrega en tienda...)
            </span>
            <textarea
              required
              rows={3}
              maxLength={500}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Ej: ¿Es compatible con tarjeta madre B450? ¿Incluye cables SATA?"
              style={{
                width: '100%',
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid var(--color-border)',
                background: 'var(--color-bg-page)',
                color: 'var(--color-text)',
                fontFamily: 'inherit',
                fontSize: '0.9rem',
                resize: 'vertical',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
              <span className="tabular-nums">{questionText.length} / 500</span>
            </div>
          </label>

          <label style={{ display: 'grid', gap: 5 }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
              Teléfono o WhatsApp (opcional, para avisarte en caso de notificación urgente)
            </span>
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={user?.phone || '0414-1234567'}
              style={{
                padding: '9px 12px',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                background: 'var(--color-bg-page)',
                color: 'var(--color-text)',
                fontSize: '0.88rem',
              }}
            />
          </label>

          {feedback && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                fontSize: '0.86rem',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: feedback.type === 'success' ? 'rgba(22, 163, 74, 0.1)' : 'rgba(220, 38, 38, 0.1)',
                color: feedback.type === 'success' ? 'var(--color-success)' : 'var(--color-danger)',
                border: `1px solid ${feedback.type === 'success' ? 'rgba(22, 163, 74, 0.25)' : 'rgba(220, 38, 38, 0.25)'}`,
              }}
            >
              {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <HelpCircle size={16} />}
              <span>{feedback.message}</span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              disabled={submitting || questionText.trim().length < 5}
              className="btn btn--primary btn--pill"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, opacity: submitting ? 0.7 : 1 }}
            >
              <Send size={15} />
              {submitting ? 'Enviando a SVA…' : 'Preguntar al Asesor'}
            </button>
          </div>
        </form>

        {/* Listado de preguntas respondidas */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <MessageSquare size={16} style={{ color: 'var(--color-text-muted)' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
              Respuestas oficiales ({questions.length})
            </h3>
          </div>

          {loading && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.88rem' }}>
              Cargando preguntas de la comunidad…
            </div>
          )}

          {!loading && questions.length === 0 && (
            <div
              style={{
                padding: '28px 20px',
                textAlign: 'center',
                border: '1px dashed var(--color-border)',
                borderRadius: 14,
                background: 'var(--color-surface)',
                color: 'var(--color-text-muted)',
              }}
            >
              <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--color-text)' }}>
                Aún no hay preguntas respondidas sobre este producto.
              </p>
              <p style={{ margin: 0, fontSize: '0.84rem' }}>
                ¿Tienes dudas técnicas o de compatibilidad? Sé el primero en consultar arriba.
              </p>
            </div>
          )}

          {!loading && questions.length > 0 && (
            <div style={{ display: 'grid', gap: 14 }}>
              {questions.map((q) => (
                <article
                  key={q.question_id}
                  style={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 12,
                    padding: '14px 18px',
                    display: 'grid',
                    gap: 10,
                  }}
                >
                  {/* Pregunta del usuario */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--color-text)' }}>
                        {q.author_name}
                      </span>
                      <span className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} /> {formatDate(q.created_at)}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--color-text)', lineHeight: 1.45 }}>
                      {q.question}
                    </p>
                  </div>

                  {/* Respuesta del equipo PC TRONIC */}
                  {q.answer && (
                    <div
                      style={{
                        background: 'var(--color-surface-muted, #f1f5f9)',
                        borderRadius: 8,
                        padding: '10px 14px',
                        borderLeft: '3px solid var(--color-brand-primary)',
                        display: 'grid',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            color: 'var(--color-brand-primary)',
                          }}
                        >
                          <ShieldCheck size={14} /> Respuesta PC TRONIC
                        </span>
                        {q.answered_at && (
                          <span className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                            {formatDate(q.answered_at)}
                          </span>
                        )}
                      </div>
                      <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text)', lineHeight: 1.45 }}>
                        {q.answer}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal de identificación rápida para capturar datos y enviar la pregunta */}
      {showAuthModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(5px)',
            WebkitBackdropFilter: 'blur(5px)',
            zIndex: 1200,
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !authBusy) setShowAuthModal(false);
          }}
        >
          <div
            className="panel-card"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 20,
              maxWidth: 440,
              width: '100%',
              padding: 24,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              display: 'grid',
              gap: 16,
              position: 'relative',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <span className="eyebrow" style={{ margin: 0 }}>Paso previo al envío</span>
                <h3 id="auth-modal-title" style={{ fontSize: '1.18rem', fontWeight: 800, margin: '4px 0 0' }}>
                  Identifícate para enviar
                </h3>
              </div>
              <button
                type="button"
                onClick={() => !authBusy && setShowAuthModal(false)}
                className="btn btn--outline btn--sm"
                style={{ padding: '6px 8px', borderRadius: '50%' }}
                aria-label="Cerrar ventana"
              >
                <X size={16} />
              </button>
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.5 }}>
              Para comunicarnos más rápido y que el asesor técnico de PC TRONIC te responda directamente, identifícate en un instante:
            </p>

            {/* Vista previa de la consulta escrita */}
            <div
              style={{
                padding: '10px 14px',
                background: 'var(--color-bg-page)',
                borderRadius: 10,
                borderLeft: '3px solid var(--color-brand-primary)',
                fontSize: '0.84rem',
                fontStyle: 'italic',
                color: 'var(--color-text)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={questionText}
            >
              &ldquo;{questionText}&rdquo;
            </div>

            {/* Selector de modo: Crear cuenta vs Iniciar sesión */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                background: 'var(--color-bg-page)',
                padding: 4,
                borderRadius: 10,
                border: '1px solid var(--color-border)',
                gap: 4,
              }}
            >
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setAuthError(null); }}
                style={{
                  padding: '7px 12px',
                  borderRadius: 7,
                  border: 'none',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: authMode === 'register' ? 'var(--color-surface)' : 'transparent',
                  color: authMode === 'register' ? 'var(--color-text)' : 'var(--color-text-muted)',
                  boxShadow: authMode === 'register' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}
              >
                Crear cuenta
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(null); }}
                style={{
                  padding: '7px 12px',
                  borderRadius: 7,
                  border: 'none',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: authMode === 'login' ? 'var(--color-surface)' : 'transparent',
                  color: authMode === 'login' ? 'var(--color-text)' : 'var(--color-text-muted)',
                  boxShadow: authMode === 'login' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}
              >
                Ya tengo cuenta
              </button>
            </div>

            {authError && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  fontSize: '0.82rem',
                  background: 'rgba(220, 38, 38, 0.1)',
                  color: 'var(--color-danger)',
                  border: '1px solid rgba(220, 38, 38, 0.25)',
                }}
              >
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthModalSubmit} style={{ display: 'grid', gap: 12 }}>
              {authMode === 'register' ? (
                <>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Nombre y Apellido
                    </span>
                    <input
                      required
                      type="text"
                      minLength={2}
                      maxLength={100}
                      value={authFullName}
                      onChange={(e) => setAuthFullName(e.target.value)}
                      placeholder="Ej: Carlos Silva"
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-bg-page)',
                        color: 'var(--color-text)',
                        fontSize: '0.88rem',
                      }}
                    />
                  </label>

                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Teléfono o WhatsApp (para comunicarnos rápido)
                    </span>
                    <input
                      required
                      type="tel"
                      minLength={7}
                      maxLength={30}
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      placeholder="0414-1234567"
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-bg-page)',
                        color: 'var(--color-text)',
                        fontSize: '0.88rem',
                      }}
                    />
                  </label>

                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Correo electrónico
                    </span>
                    <input
                      required
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="carlos@correo.com"
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-bg-page)',
                        color: 'var(--color-text)',
                        fontSize: '0.88rem',
                      }}
                    />
                  </label>

                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Contraseña (mínimo 6 caracteres)
                    </span>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••"
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-bg-page)',
                        color: 'var(--color-text)',
                        fontSize: '0.88rem',
                      }}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="btn btn--primary btn--pill"
                    style={{
                      marginTop: 6,
                      padding: '11px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      opacity: authBusy ? 0.7 : 1,
                    }}
                  >
                    <UserPlus size={16} />
                    {authBusy ? 'Registrando y enviando…' : 'Registrarme y Enviar Pregunta →'}
                  </button>
                </>
              ) : (
                <>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Correo electrónico
                    </span>
                    <input
                      required
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-bg-page)',
                        color: 'var(--color-text)',
                        fontSize: '0.88rem',
                      }}
                    />
                  </label>

                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Contraseña
                    </span>
                    <input
                      required
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••"
                      style={{
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-bg-page)',
                        color: 'var(--color-text)',
                        fontSize: '0.88rem',
                      }}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="btn btn--primary btn--pill"
                    style={{
                      marginTop: 6,
                      padding: '11px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      opacity: authBusy ? 0.7 : 1,
                    }}
                  >
                    <LogIn size={16} />
                    {authBusy ? 'Iniciando y enviando…' : 'Iniciar Sesión y Enviar Pregunta →'}
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
