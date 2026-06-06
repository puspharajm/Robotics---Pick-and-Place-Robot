import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';

interface ActivityHeatmapProps {
    data: {x: number, y: number}[];
    isDarkMode: boolean;
}

export function ActivityHeatmap({ data, isDarkMode }: ActivityHeatmapProps) {
    const d3Container = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!d3Container.current) return;
        
        d3.select(d3Container.current).selectAll("*").remove();

        // Canvas dimensions
        const width = 280;
        const height = 150;
        
        const svg = d3.select(d3Container.current)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .style("overflow", "visible");

        // We assume coordinates for robot reach are roughly -1.5 to 1.5 in x and target -0.5 to -1.5 in y.
        // Let's just scale -1.5, 1.5 mapping to width, and -1.5, 0.5 mapping to height
        const x = d3.scaleLinear().domain([-1.5, 1.5]).range([0, width]);
        const y = d3.scaleLinear().domain([-1.5, 0.5]).range([height, 0]);

        // Compute density
        const densityData = d3.contourDensity<{x: number, y: number}>()
            .x(d => x(d.x))
            .y(d => y(d.y))
            .size([width, height])
            .bandwidth(15)
            (data || []);

        const colorScale = d3.scaleLinear<string>()
            .domain([0, d3.max(densityData, d => d.value) || 0.1])
            .range(["rgba(255, 0, 0, 0)", "rgba(255, 0, 0, 0.8)"]);

        svg.insert("g", "g")
            .selectAll("path")
            .data(densityData)
            .enter().append("path")
            .attr("d", d3.geoPath())
            .attr("fill", d => colorScale(d.value));

        // Draw points as well
        svg.append("g")
            .selectAll("circle")
            .data(data || [])
            .enter()
            .append("circle")
            .attr("cx", d => x(d.x))
            .attr("cy", d => y(d.y))
            .attr("r", 2)
            .attr("fill", isDarkMode ? "white" : "black");
            
    }, [data, isDarkMode]);

    return (
        <div className="w-full flex justify-center py-2 relative">
            <div ref={d3Container} />
            {(!data || data.length === 0) && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">No Activity Data</span>
                </div>
            )}
        </div>
    );
}
