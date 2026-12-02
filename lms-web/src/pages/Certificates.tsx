import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Award, BadgeCheck, Copy, Download, Eye, Printer, SearchX, ShieldCheck } from 'lucide-react';
import { api } from '../api/endpoints';
import { errorMessage, statusOf } from '../api/http';
import { qk, useProfile } from '../api/queries';
import { CertificateView } from '../components/CertificateView';
import type { Certificate } from '../api/types';
import { fmtDate } from '../lib/format';
import { useSession } from '../lib/auth';
import { Brand, ThemeToggle } from '../components/AppShell';
import { Button, ButtonLink, Card, EmptyState, ErrorState, PageHeader, Skeleton, Spinner, toast } from '../components/ui';

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CertificatesPage() {
  const certs = useQuery({ queryKey: qk.certificates, queryFn: api.certificates.mine });

  return (
    <>
      <PageHeader eyebrow="Достижения" title="Сертификаты" subtitle="Сертификат выдаётся автоматически после успешной сдачи итогового теста." />
      {certs.isError ? (
        <ErrorState text={errorMessage(certs.error)} onRetry={() => certs.refetch()} />
      ) : !certs.data ? (
        <div className="grid sm:grid-cols-2 gap-5">{[0, 1].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
      ) : certs.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Award className="size-5" />}
            title="Сертификатов пока нет"
            text="Пройдите уроки курса и сдайте итоговый тест — сертификат появится здесь."
            action={<ButtonLink to="/learning">Моё обучение</ButtonLink>}
          />
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-5">
          {certs.data.map((c) => <CertificateCard key={c.id} cert={c} />)}
        </div>
      )}
    </>
  );
}

function CertificateCard({ cert }: { cert: Certificate }) {
  const download = useMutation({
    mutationFn: () => api.certificates.download(cert.id),
    onSuccess: (blob) => saveBlob(blob, `${cert.certificateNumber}.pdf`),
    onError: (e) => toast.error(errorMessage(e, 'Не удалось скачать PDF')),
  });
  const link = `${location.origin}/verify/${cert.certificateNumber}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Ссылка для проверки скопирована');
    } catch {
      toast.info(link);
    }
  };

  return (
    <Card className="relative overflow-hidden p-6 sm:p-7">
      <div className="absolute -right-12 -top-12 size-44 rounded-full bg-highlight" aria-hidden />
      <Award className="absolute right-5 top-5 size-8 text-on-highlight" aria-hidden />
      <div className="relative">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-accent">
          <Award className="size-4" /> Сертификат
        </div>
        <h3 className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] leading-snug pr-24">{cert.courseTitle}</h3>
        <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-muted text-xs font-semibold">Результат</div>
            <div className="font-display font-bold text-2xl tabular-nums">{cert.score}%</div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">Выдан</div>
            <div className="font-bold">{fmtDate(cert.issuedAt)}</div>
          </div>
        </div>
        <div className="mt-4 font-mono text-xs text-muted break-all">{cert.certificateNumber}</div>
        <div className="mt-6 flex flex-wrap gap-2">
          <ButtonLink to={`/certificates/${cert.id}`}>
            <Eye className="size-4" /> Открыть
          </ButtonLink>
          {!IS_MOCK && (
            <Button variant="secondary" icon={<Download className="size-4" />} loading={download.isPending} onClick={() => download.mutate()}>
              PDF
            </Button>
          )}
          <Button variant="secondary" icon={<Copy className="size-4" />} onClick={copy}>
            Ссылка для проверки
          </Button>
        </div>
      </div>
    </Card>
  );
}

/* ============ Просмотр и печать сертификата ============ */
const IS_MOCK = import.meta.env.VITE_MOCK === 'true';

export function CertificateViewPage() {
  const id = Number(useParams().id);
  const session = useSession()!;
  const profile = useProfile();
  const certs = useQuery({ queryKey: qk.certificates, queryFn: api.certificates.mine });
  const cert = certs.data?.find((c) => c.id === id);
  const download = useMutation({
    mutationFn: () => api.certificates.download(id),
    onSuccess: (blob) => saveBlob(blob, `${cert?.certificateNumber ?? 'certificate'}.pdf`),
    onError: (e) => toast.error(errorMessage(e, 'Не удалось скачать PDF')),
  });

  if (certs.isError) return <ErrorState text={errorMessage(certs.error)} onRetry={() => certs.refetch()} />;
  if (!certs.data) return <Spinner />;
  if (!cert)
    return (
      <div className="p-8">
        <EmptyState icon={<SearchX className="size-5" />} title="Сертификат не найден" action={<ButtonLink to="/certificates">К сертификатам</ButtonLink>} />
      </div>
    );

  const studentName = (profile.data?.kind === 'student' && profile.data.data.fullName) || session.email;
  return (
    <div className="min-h-screen bg-bg">
      <header className="no-print mx-auto max-w-6xl flex flex-wrap items-center gap-3 px-4 sm:px-8 py-4">
        <ButtonLink to="/certificates" variant="ghost">
          <ArrowLeft className="size-4" /> Сертификаты
        </ButtonLink>
        <div className="ml-auto flex flex-wrap gap-2">
          {!IS_MOCK && (
            <Button variant="secondary" icon={<Download className="size-4" />} loading={download.isPending} onClick={() => download.mutate()}>
              Скачать PDF
            </Button>
          )}
          <Button icon={<Printer className="size-4" />} onClick={() => window.print()}>
            Печать / сохранить в PDF
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 sm:px-8 pb-12">
        <CertificateView data={{ studentName, courseTitle: cert.courseTitle, score: cert.score, issuedAt: cert.issuedAt, certificateNumber: cert.certificateNumber }} />
        <p className="no-print mt-4 text-center text-sm text-muted">В окне печати выберите «Сохранить как PDF» и альбомную ориентацию.</p>
      </main>
    </div>
  );
}

/* ============ Публичная проверка ============ */
export function VerifyPage() {
  const { certificateNumber } = useParams();
  const navigate = useNavigate();
  const session = useSession();
  const [num, setNum] = useState(certificateNumber ?? '');
  const res = useQuery({
    queryKey: ['verify', certificateNumber],
    queryFn: () => api.certificates.verify(certificateNumber!),
    enabled: !!certificateNumber,
    retry: false,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (num.trim()) navigate(`/verify/${num.trim().toUpperCase()}`);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="mx-auto w-full max-w-3xl flex items-center justify-between px-4 sm:px-8 h-16">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="flex-1 mx-auto w-full max-w-xl px-4 sm:px-8 py-10">
        <div className="text-center mb-8">
          <div className="mx-auto mb-5 grid place-items-center size-14 rounded-2xl bg-accent-soft text-accent">
            <ShieldCheck className="size-7" />
          </div>
          <h1 className="text-[28px] font-bold">Проверка сертификата</h1>
          <p className="mt-2 text-muted">Введите номер, указанный на сертификате.</p>
        </div>
        <form onSubmit={submit} className="flex gap-2">
          <input
            value={num}
            onChange={(e) => setNum(e.target.value)}
            aria-label="Номер сертификата"
            placeholder="CERT-XXXXXXXXXXXXXXXX"
            className="flex-1 h-12 px-4 bg-surface border border-line rounded-xl font-mono text-sm uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
          <Button type="submit" size="lg">Проверить</Button>
        </form>

        <div className="mt-8">
          {res.isLoading && <Spinner label="Проверяем…" />}
          {res.isError &&
            (statusOf(res.error) === 401 && !session ? (
              // Gateway требует JWT даже для /verify — см. фидбек по бэку
              <Card className="p-6 text-center">
                <p className="font-semibold">Для проверки сейчас нужно войти в систему.</p>
                <ButtonLink to={`/login?next=/verify/${certificateNumber}`} className="mt-4">Войти</ButtonLink>
              </Card>
            ) : (
              <Card>
                <EmptyState icon={<SearchX className="size-5" />} title="Сертификат не найден" text="Проверьте номер — возможно, в нём опечатка." />
              </Card>
            ))}
          {res.data && (
            <Card className="p-6 sm:p-8 border-2 border-success/40 animate-rise">
              <div className="flex items-center gap-2 text-success font-bold">
                <BadgeCheck className="size-5" /> Сертификат подлинный
              </div>
              <dl className="mt-6 space-y-4">
                {[
                  ['Выдан', res.data.studentName],
                  ['Курс', res.data.courseTitle],
                  ['Результат теста', `${res.data.score}%`],
                  ['Дата выдачи', fmtDate(res.data.issuedAt)],
                  ['Номер', res.data.certificateNumber],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-line pb-3 last:border-0">
                    <dt className="text-sm text-muted">{k}</dt>
                    <dd className="text-sm font-bold text-right break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
