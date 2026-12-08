import React from 'react';
import { Facebook, Instagram, Linkedin, Twitter, Youtube, Globe, Music2 } from 'lucide-react';

const ICONS = { facebook: Facebook, instagram: Instagram, linkedin: Linkedin, twitter: Twitter, youtube: Youtube, website: Globe, tiktok: Music2 };

export function SocialIcon({ kind, size = 16 }) {
  const I = ICONS[kind] || Globe;
  return <I size={size} />;
}

export const normalizeUrl = (u) => (!u ? '' : /^https?:\/\//i.test(u) ? u : `https://${u.replace(/^@/, '')}`);

export function SocialLinks({ client, className = '' }) {
  const kinds = ['website', 'facebook', 'instagram', 'linkedin', 'twitter', 'tiktok', 'youtube'].filter((k) => client?.[k]);
  if (!kinds.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {kinds.map((k) => (
        <a key={k} href={normalizeUrl(client[k])} target="_blank" rel="noreferrer" title={k}
          className="w-10 h-10 rounded-xl bg-soft text-ink-2 grid place-items-center transition-all duration-200 hover:bg-brand hover:text-brand-on hover:-translate-y-0.5 hover:shadow-glow">
          <SocialIcon kind={k} size={17} />
        </a>
      ))}
    </div>
  );
}
