"use client";

import { useState } from "react";
import performanceModeAtom from "@/lib/atoms/performance-mode";
import { useAtom } from "jotai";

import Image from "next/image";
import {
  StaticImageData,
  type StaticImport,
} from "next/dist/shared/lib/get-img-props";
import { Lens } from "./ui/lens";
import { cn } from "@/lib/utils";

export interface ImageProps {
  img: StaticImport;
  alt: string;
  className?: string;
  innerClassName?: string;
  height?: number;
}

export function ImageComponent({
  img,
  alt,
  height,
  className,
  innerClassName,
}: ImageProps) {
  const [performanceMode] = useAtom(performanceModeAtom);
  const [hovering, setHovering] = useState(false);

  const image = img as StaticImageData;

  return (
    <div className={cn("relative overflow-clip", className)}>
      {performanceMode ? (
        <Image
          src={image}
          alt={alt}
          height={height ?? image.height}
          placeholder="blur"
          blurDataURL={image.blurDataURL}
          className={innerClassName}
        />
      ) : (
        <Lens hovering={hovering} setHovering={setHovering}>
          <Image
            src={image}
            alt={alt}
            height={height ?? image.height}
            placeholder="blur"
            blurDataURL={image.blurDataURL}
            className={innerClassName}
          />
        </Lens>
      )}
    </div>
  );
}
