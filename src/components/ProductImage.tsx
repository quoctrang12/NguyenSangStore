import { Icon } from './Icon';

export function ProductImage({ src, alt, className = '' }: { src: string | null; alt: string; className?: string }) {
  if (!src)
    return (
      <div className={`img-placeholder ${className}`}>
        <Icon name="box" size={28} />
      </div>
    );
  return <img className={className} src={src} alt={alt} loading="lazy" decoding="async" />;
}
