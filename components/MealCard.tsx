import Image from "next/image";
import Link from "next/link";

/**
 * Props for the {@link MealCard} component.
 */
export interface MealCardProps {
  /** Unique meal identifier for routing to the detail page. */
  id: string;
  /** Display name of the meal. */
  name: string;
  /** Validated thumbnail URL, or `null` when unavailable. */
  thumbnail: string | null;
  /** Optional category name (e.g. "Beef", "Dessert"). */
  category?: string | null;
  /** Optional area/cuisine name (e.g. "Italian", "Japanese"). */
  area?: string | null;
  /** Marks above-the-fold first-row cards to load eagerly for LCP hygiene. */
  isPriority?: boolean;
  /** Optional canonical homepage URL preserved for progressive back navigation. */
  returnPath?: string;
}

/**
 * Displays a clickable meal card with thumbnail (or accessible fallback),
 * heading, and optional category/area badges linking to `/meals/[id]`.
 */
export default function MealCard({
  id,
  name,
  thumbnail,
  category,
  area,
  isPriority = false,
  returnPath,
}: MealCardProps) {
  const baseHref = `/meals/${encodeURIComponent(id)}`;
  const href =
    returnPath && returnPath !== "/"
      ? `${baseHref}?from=${encodeURIComponent(returnPath)}`
      : baseHref;

  const hasTags = Boolean(category || area);

  return (
    <Card href={href}>
      <CardImage src={thumbnail} isPriority={isPriority} />
      <CardContent>
        <CardTitle>{name}</CardTitle>
        {hasTags ? (
          <CardTags>
            {category ? <Tag variant="blue">{category}</Tag> : null}
            {area ? <Tag variant="green">{area}</Tag> : null}
          </CardTags>
        ) : null}
      </CardContent>
    </Card>
  );
}

interface CardProps {
  href: string;
  children: React.ReactNode;
}

function Card({ href, children }: CardProps) {
  return (
    <Link
      href={href}
      className="flex flex-col h-full bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden hover:shadow-md transition-shadow duration-200"
    >
      {children}
    </Link>
  );
}

interface CardImageProps {
  src: string | null;
  isPriority: boolean;
}

function CardImage({ src, isPriority }: CardImageProps) {
  if (src === null) {
    return (
      <div
        aria-hidden="true"
        className="h-48 w-full bg-gray-100 text-gray-600 flex items-center justify-center shrink-0 px-4 text-center text-sm font-medium"
      >
        No image available
      </div>
    );
  }

  return (
    <div className="relative h-48 w-full bg-gray-100 shrink-0">
      <Image
        src={src}
        alt=""
        fill
        loading={isPriority ? "eager" : "lazy"}
        className="object-cover"
        sizes="(max-width: 639px) 100vw, (max-width: 767px) 50vw, (max-width: 1023px) 33vw, (max-width: 1279px) 38vw, 310px"
      />
    </div>
  );
}

interface CardContentProps {
  children: React.ReactNode;
}

function CardContent({ children }: CardContentProps) {
  return <div className="p-4 flex-1 flex flex-col">{children}</div>;
}

interface CardTitleProps {
  children: React.ReactNode;
}

function CardTitle({ children }: CardTitleProps) {
  return (
    <h3 className="text-lg font-semibold text-gray-900 mb-2 line-clamp-2">
      {children}
    </h3>
  );
}

interface CardTagsProps {
  children: React.ReactNode;
}

function CardTags({ children }: CardTagsProps) {
  return (
    <div className="mt-auto flex flex-wrap gap-2 text-sm">{children}</div>
  );
}

interface TagProps {
  variant: "blue" | "green";
  children: React.ReactNode;
}

const TAG_VARIANT_CLASSES: Record<TagProps["variant"], string> = {
  blue: "bg-blue-100 text-blue-900",
  green: "bg-green-100 text-green-900",
};

function Tag({ variant, children }: TagProps) {
  return (
    <span
      className={`${TAG_VARIANT_CLASSES[variant]} border border-transparent px-2.5 py-0.5 rounded text-sm font-medium`}
    >
      {children}
    </span>
  );
}
