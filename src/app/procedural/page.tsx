"use client";

import { useRef } from "react";
import styles from "../landing.module.css";
import ProceduralCanvas from "@/components/grass/ProceduralCanvas";

export default function ProceduralPage() {
  const pageRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={pageRef} className={styles.page}>
      <ProceduralCanvas />
    </div>
  );
}
