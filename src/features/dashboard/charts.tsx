"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--muted)", fontSize: 12, tickLine: false, axisLine: false } as const;
const tooltipStyle = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)", fontSize: 12 };

export function HoursByTypeChart({ data }: { data: { tipo: string; horas: number }[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Sin horas aprobadas en el periodo.</p>;
  return (
    <div className="h-64" role="img" aria-label="Horas aprobadas por tipo">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid horizontal={false} stroke="var(--grid)" />
          <XAxis type="number" {...axis} unit=" h" />
          <YAxis type="category" dataKey="tipo" width={110} {...axis} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--grid)", opacity: 0.5 }} formatter={(v) => [`${Number(v).toFixed(2)} h`, "Horas"]} />
          <Bar dataKey="horas" fill="var(--series-1)" radius={[0, 4, 4, 0]} barSize={14} label={{ position: "right", fontSize: 11, fill: "var(--foreground)", formatter: (v: unknown) => Number(v).toFixed(1) }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProgressByProjectChart({ data }: { data: { proyecto: string; planificado: number; aprobado: number | null }[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Sin proyectos activos.</p>;
  return (
    <div className="h-72" role="img" aria-label="Avance planificado vs aprobado por proyecto">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="proyecto" {...axis} />
          <YAxis domain={[0, 100]} unit="%" {...axis} width={44} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--grid)", opacity: 0.5 }} formatter={(v, n) => [v === null ? "N/D" : `${Number(v).toFixed(1)} %`, n]} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="planificado" name="Planificado" fill="var(--series-2)" radius={[4, 4, 0, 0]} barSize={16} />
          <Bar dataKey="aprobado" name="Aprobado" fill="var(--series-1)" radius={[4, 4, 0, 0]} barSize={16} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
