import { useSearchParams } from 'react-router-dom';
import ProviderDirectory from './ProviderDirectory';
import ProviderProfile from './ProviderProfile';
import './providers.css';

export default function ProviderManagement() {
  const [params, setParams] = useSearchParams();
  const selected = params.get('provider');
  function open(id: string) {
    const next = new URLSearchParams(params);
    next.set('provider', id);
    setParams(next);
    window.scrollTo({ top: 0 });
  }
  function back() {
    const next = new URLSearchParams(params);
    next.delete('provider');
    setParams(next);
    window.scrollTo({ top: 0 });
  }
  return selected ? <ProviderProfile key={selected} id={selected} back={back} /> : <ProviderDirectory open={open} />;
}
