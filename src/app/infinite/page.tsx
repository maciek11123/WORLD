"use client";

import { useRef } from "react";
import styles from "../landing.module.css";
import InfiniteCanvas from "@/components/grass/InfiniteCanvas";

export default function InfinitePage() {
  const pageRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={pageRef} className={styles.page}>
      <InfiniteCanvas />
    </div>
  );
}
