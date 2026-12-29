import { AlertCircle, CheckCircle2, LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
export function Notice({ children, error = false }: { children?: ReactNode; error?: boolean }) {
  if (!children) return null;
  return (
    <div className={'notice ' + (error ? 'error' : '')} role={error ? 'alert' : 'status'}>
      {error ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}
      <div>{children}</div>
    </div>
  );
}
export function Status({ value }: { value: string }) {
  return (
    <span className={'status status-' + value.toLowerCase()}>
      {value.replaceAll('_', ' ').toLowerCase()}
    </span>
  );
}
export function Loading({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <div className="loading">
      <LoaderCircle className="spin" size={20} />
      {children}
    </div>
  );
}
export function PageTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
