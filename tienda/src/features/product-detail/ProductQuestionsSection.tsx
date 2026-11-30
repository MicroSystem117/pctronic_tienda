import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
} from 'lucide-react';
import { storeApi } from '../../shared/api/client';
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
  const { user, accessToken } = useCustomerAuth();
  const location = useLocation();

  const [questions, setQuestions] = useState<readonly ProductQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(false);

  // Formulario
  const [questionText, setQuestionText] = useState('');
  const [contact, setContact] = useState(user?.phone || user?.email || '');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Auto-completar contacto si el usuario inicia sesión
  useEffect(() => {
    if (user && !contact) {
      setContact(user.phone || user.email);
    }
  }, [user, contact]);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user || !accessToken) {
      setFeedback({ type: 'error', message: 'Debes iniciar sesión para enviar una pregunta' });
      return;
    }

    const trimmedQ = questionText.trim();
    if (trimmedQ.length < 5) {
      setFeedback({ type: 'error', message: 'Escribe una pregunta de al menos 5 caracteres' });
      return;
    }

    setSubmitting(true);
    try {
      await storeApi.askProductQuestion(
        product.slug,
        {
          author_name: user.full_name,
          contact: contact.trim() || user.phone || user.email || null,
          question: trimmedQ,
        },
        accessToken,
      );

      setQuestionText('');
      setFeedback({
        type: 'success',
        message: '¡Pregunta enviada! Nuestro equipo en SVA la responderá en breve y aparecerá aquí.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo enviar la consulta',
      });
    } finally {
      setSubmitting(false);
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
        {/* Formulario para preguntar: Requiere sesión de cliente */}
        {!user ? (
          <div
            className="panel-card"
            style={{
              background: 'var(--color-surface)',
              border: '1px dashed var(--color-border)',
              borderRadius: 16,
              padding: '28px 24px',
              textAlign: 'center',
              display: 'grid',
              gap: 16,
              placeItems: 'center',
            }}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: 'rgba(37, 99, 235, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--color-brand-primary)',
              }}
            >
              <LogIn size={26} />
            </div>

            <div style={{ maxWidth: 460 }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 8px' }}>
                Inicia sesión para hacer una pregunta
              </h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.5 }}>
                Para consultar disponibilidad, compatibilidad o detalles técnicos y recibir la respuesta de nuestros asesores en tu perfil, ingresa con tu cuenta.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
              <Link
                to={`/mi-cuenta?redirect=${encodeURIComponent(location.pathname)}`}
                className="btn btn--primary btn--pill"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
              >
                <LogIn size={15} /> Iniciar sesión
              </Link>
              <Link
                to={`/mi-cuenta?mode=register&redirect=${encodeURIComponent(location.pathname)}`}
                className="btn btn--outline btn--pill"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
              >
                <UserPlus size={15} /> Crear cuenta
              </Link>
            </div>
          </div>
        ) : (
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
                placeholder={user.phone || '0414-1234567'}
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
        )}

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
    </section>
  );
}
