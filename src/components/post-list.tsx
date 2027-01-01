"use client";

import { Search } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { PostCard } from "@/components/post-card";
import { useBlogContext } from "@/components/blog-context";

export function PostList() {
  const { paginatedPosts, searchQuery } = useBlogContext();

  return (
    <div className="w-full p-3.5 sm:p-5 flex flex-col gap-3.5 sm:gap-5">
      {/* The first cards come in with the page, not after it */}
      <AnimatePresence mode="popLayout" initial={false}>
        {paginatedPosts.length > 0 ? (
          paginatedPosts.map((post) => (
            <PostCard
              {...post}
              key={post.slug}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
            />
          ))
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-full h-40 flex flex-col items-center justify-center text-muted-foreground gap-2"
          >
            <Search className="size-8 opacity-20" />
            <p className="text-sm">
              No posts found matching &quot;{searchQuery}&quot;
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
