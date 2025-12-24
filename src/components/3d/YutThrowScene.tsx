import React, { useState, useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerspectiveCamera, Environment, ContactShadows } from '@react-three/drei';
import { YutStick } from './YutStick';
import { YutResult } from '../../logic/types';
import * as THREE from 'three';

interface YutThrowSceneProps {
    result: YutResult | null;
    onAnimationComplete: () => void;
}

const ThrowAnimation: React.FC<{ result: YutResult | null; onComplete: () => void }> = ({ result, onComplete }) => {
    // Animation state
    const [animating, setAnimating] = useState(false);
    const startTime = useRef(0);

    // Target rotations for each stick based on result
    // 0: Back-Do Stick, 1, 2, 3: Normal Sticks
    // Flat Up: Rotation X = Math.PI / 2 (or -Math.PI/2 depending on model orientation)
    // Round Up: Rotation X = -Math.PI / 2

    // Let's define "Flat Up" as showing the flat side.
    // My YutStick model:
    // Cylinder (Round) is theta 0 to PI.
    // Flat side is the diameter.
    // If we rotate X by 0, we see... side?
    // Let's assume default is vertical.
    // We need them to land horizontal.
    // Flat Up: Rotation Z = Math.PI / 2. Rotation Y = 0.
    // Round Up: Rotation Z = Math.PI / 2. Rotation Y = Math.PI.

    const getTargetRotations = (res: YutResult) => {
        const flat = [0, 0, Math.PI]; // Flat side up (facing camera/up)
        const round = [0, Math.PI, Math.PI]; // Round side up

        // Default all round
        let rotations = [round, round, round, round];

        switch (res) {
            case YutResult.DO: // 1 Flat
                rotations[1] = flat;
                break;
            case YutResult.BACK_DO: // 1 Flat (Marked stick)
                rotations[0] = flat; // Stick 0 is marked
                break;
            case YutResult.GAE: // 2 Flat
                rotations[1] = flat;
                rotations[2] = flat;
                break;
            case YutResult.GEOL: // 3 Flat
                rotations[1] = flat;
                rotations[2] = flat;
                rotations[3] = flat;
                break;
            case YutResult.YUT: // 4 Flat
                rotations = [flat, flat, flat, flat];
                break;
            case YutResult.MO: // 4 Round
                // All round
                break;
        }
        return rotations;
    };

    const [stickRotations, setStickRotations] = useState<number[][]>([
        [0, Math.PI, Math.PI], [0, Math.PI, Math.PI], [0, Math.PI, Math.PI], [0, Math.PI, Math.PI]
    ]);

    const [stickPositions, setStickPositions] = useState<number[][]>([
        [-1.5, 0, 0], [-0.5, 0, 0], [0.5, 0, 0], [1.5, 0, 0]
    ]);

    useEffect(() => {
        if (result !== null) {
            setAnimating(true);
            startTime.current = Date.now();
        }
    }, [result]);

    useFrame(() => {
        if (!animating || result === null) return;

        const elapsed = (Date.now() - startTime.current) / 1000;
        const duration = 1.5; // seconds

        if (elapsed >= duration) {
            setAnimating(false);
            // Set final state
            const targets = getTargetRotations(result);
            setStickRotations(targets);
            setStickPositions([
                [-1.5, 0.5, 0], [-0.5, 0.5, 0], [0.5, 0.5, 0], [1.5, 0.5, 0]
            ]);
            onComplete();
            return;
        }

        // Parabolic arc for height
        const height = Math.sin((elapsed / duration) * Math.PI) * 5;

        // Random spin during flight
        const spin = elapsed * 10;

        const targets = getTargetRotations(result);

        const newPositions = stickPositions.map((pos, idx) => [pos[0], 0.5 + height, pos[2]]);

        // Lerp rotation towards target near end
        const progress = elapsed / duration;

        const newRotations = stickRotations.map((rot, idx) => {
            if (progress < 0.7) {
                // Spin wildly
                return [rot[0] + 0.1, rot[1] + 0.2, rot[2]];
            } else {
                // Settle
                const target = targets[idx];
                // Simple lerp (not quaternion correct but fine for simple axis)
                return [
                    THREE.MathUtils.lerp(rot[0] % (Math.PI * 2), target[0], 0.1),
                    THREE.MathUtils.lerp(rot[1] % (Math.PI * 2), target[1], 0.1),
                    THREE.MathUtils.lerp(rot[2] % (Math.PI * 2), target[2], 0.1)
                ];
            }
        });

        setStickPositions(newPositions as number[][]);
        setStickRotations(newRotations as number[][]);
    });

    return (
        <group>
            {stickPositions.map((pos, idx) => (
                <YutStick
                    key={idx}
                    position={pos as [number, number, number]}
                    rotation={stickRotations[idx] as [number, number, number]}
                    isBackDoMarked={idx === 0}
                />
            ))}
        </group>
    );
};

export const YutThrowScene: React.FC<YutThrowSceneProps> = ({ result, onAnimationComplete }) => {
    return (
        <div className="w-full h-64 bg-gray-900 rounded-lg overflow-hidden">
            <Canvas shadows>
                <PerspectiveCamera makeDefault position={[0, 5, 5]} fov={50} />
                <ambientLight intensity={0.5} />
                <directionalLight position={[5, 10, 5]} intensity={1} castShadow />

                <ThrowAnimation result={result} onComplete={onAnimationComplete} />

                <ContactShadows position={[0, 0, 0]} opacity={0.5} scale={10} blur={2} far={4} />
                <gridHelper args={[20, 20, 0x444444, 0x222222]} />
            </Canvas>
        </div>
    );
};
