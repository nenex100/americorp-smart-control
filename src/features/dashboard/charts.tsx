"use client";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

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

/** Pareto: barras (magnitud por causa) + línea de % acumulado con referencia del 80 %. */
export function ParetoChart({ data, unit }: { data: { causa: string; valor: number; acumulado: number }[]; unit: string }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Sin restricciones registradas en el periodo.</p>;
  return (
    <div className="h-80" role="img" aria-label={`Pareto de causas de restricción (${unit})`}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="causa" {...axis} interval={0} angle={-25} textAnchor="end" height={80} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
          <YAxis yAxisId="v" {...axis} width={44} />
          <YAxis yAxisId="p" orientation="right" domain={[0, 100]} unit="%" {...axis} width={44} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--grid)", opacity: 0.5 }}
            formatter={(v, n) => (n === "% acumulado" ? [`${Number(v).toFixed(1)} %`, n] : [`${Number(v).toLocaleString("es-PE", { maximumFractionDigits: 2 })} ${unit}`, n])} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine yAxisId="p" y={80} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: "80 %", position: "insideTopRight", fontSize: 11, fill: "var(--muted)" }} />
          <Bar yAxisId="v" dataKey="valor" name={unit === "eventos" ? "Eventos" : "Horas"} fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={56} />
          <Line yAxisId="p" dataKey="acumulado" name="% acumulado" stroke="var(--series-2)" strokeWidth={2} dot={{ r: 3, fill: "var(--series-2)" }} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
