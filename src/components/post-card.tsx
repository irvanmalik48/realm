import { PostCardProps } from "@/lib/types/posts";
import Link from "next/link";
import { ViewTransition } from "react";
import { motion, HTMLMotionProps } from "motion/react";

const MotionLink = motion.create(Link);

type MotionPostCardProps = PostCardProps & HTMLMotionProps<"a">;

export function PostCard(props: MotionPostCardProps) {
  const {
    title,
    createdAt,
    updatedAt,
    description,
    tags,
    readingTime,
    className,
    ...motionProps
  } = props;

  return (
    <MotionLink
      href={`/blog/${props.slug}`}
      prefetch={true}
      transitionTypes={["nav-forward"]}
      className={`flex flex-col w-full bg-secondary/20 rounded-md border border-border ${className}`}
      {...motionProps}
    >
      <div className="w-full flex flex-col px-4 sm:px-5 pt-3 gap-1">
        <h3 className="w-full text-base sm:text-lg font-semibold leading-snug">
          <ViewTransition name={`post-${props.slug}`} share="title-morph" default="none">
            <span className="inline-block max-w-full">{title}</span>
          </ViewTransition>
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {createdAt === updatedAt && (
            <span>
              Published on {new Date(createdAt).toLocaleDateString()} &bull;{" "}
              Reading time: {readingTime}
            </span>
          )}
          {createdAt !== updatedAt && (
            <span>
              Published on {new Date(createdAt).toLocaleDateString()} &bull;{" "}
              Last updated on {new Date(updatedAt).toLocaleDateString()} &bull;{" "}
              Reading time: {readingTime}
            </span>
          )}
        </p>
      </div>
      <p
        className="w-full px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm text-muted-foreground/90 line-clamp-2 overflow-hidden"
        style={{
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {description}
      </p>
      <div className="w-full px-4 sm:px-5 pb-3 flex flex-wrap gap-1.5 sm:gap-2 text-2xs sm:text-xs text-muted-foreground">
        {tags.map((tag) => (
          <span
            key={tag}
            className="bg-primary text-primary-foreground px-2.5 py-0.5 rounded-full text-2xs sm:text-xs font-medium"
          >
            {tag}
          </span>
        ))}
      </div>
    </MotionLink>
  );
}
