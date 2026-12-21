import React from 'react';

interface LiquidGlassCardProps {
    children: React.ReactNode;
    className?: string;
    /** Subtle vertical fluted/ribbed optical glass strip accent along the left edge */
    flutedEdge?: boolean;
}

export default function LiquidGlassCard({
    children,
    className = '',
    flutedEdge = false,
}: LiquidGlassCardProps) {
    return (
        <div className={`liquid-glass-card ${className}`}>
            {flutedEdge && (
                <div
                    aria-hidden="true"
                    className="fluted-glass-strip pointer-events-none absolute inset-y-0 left-0 w-3 sm:w-3.5"
                />
            )}
            <div className={flutedEdge ? 'relative pl-4 sm:pl-5' : 'relative'}>
                {children}
            </div>
        </div>
    );
}
