import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Mesh } from 'three';

interface YutStickProps {
    position: [number, number, number];
    rotation: [number, number, number];
    isBackDoMarked?: boolean;
}

export const YutStick: React.FC<YutStickProps> = ({ position, rotation, isBackDoMarked }) => {
    const meshRef = useRef<Mesh>(null);

    // Geometry:
    // A cylinder for the round side.
    // A box to "cut" the flat side? Or just scale a cylinder?
    // Simplest: A cylinder scaled on one axis to look semi-circular? No.
    // Let's use a CylinderGeometry with 32 segments.
    // To make it flat, we can just use a visual trick:
    // A half-cylinder?
    // Or just a box with rounded edges?
    // Let's use a Cylinder and a Box.
    // Actually, standard Yut stick is a semi-cylinder.
    // CylinderGeometry(radiusTop, radiusBottom, height, radialSegments, heightSegments, openEnded, thetaStart, thetaLength)
    // thetaLength = Math.PI (Half cylinder)

    return (
        <group position={position} rotation={rotation}>
            {/* Round Side (Half Cylinder) */}
            <mesh position={[0, 0, 0]} rotation={[0, 0, 0]}>
                <cylinderGeometry args={[0.5, 0.5, 4, 32, 1, false, 0, Math.PI]} />
                <meshStandardMaterial color="#d4a373" />
            </mesh>

            {/* Flat Side (Plane or Box to close the gap) */}
            <mesh position={[0, 0, 0]} rotation={[0, 0, 0]}>
                <boxGeometry args={[1, 4, 0.1]} /> {/* Width, Height, Depth */}
                {/* Adjust position to cover the flat face */}
                {/* Cylinder center is at 0. Half cylinder goes from x=-0.5 to 0.5? No, radius 0.5. */}
                {/* The flat face is along the diameter. */}
                <meshStandardMaterial color="#fefae0" />
            </mesh>

            {/* Back-Do Mark */}
            {isBackDoMarked && (
                <mesh position={[0, 1, 0.06]} rotation={[0, 0, 0]}>
                    <planeGeometry args={[0.3, 0.3]} />
                    <meshStandardMaterial color="red" />
                </mesh>
            )}

            {/* Decorative bands */}
            <mesh position={[0, 1.5, 0]}>
                <torusGeometry args={[0.51, 0.05, 16, 32, Math.PI]} />
                <meshStandardMaterial color="#333" />
            </mesh>
            <mesh position={[0, -1.5, 0]}>
                <torusGeometry args={[0.51, 0.05, 16, 32, Math.PI]} />
                <meshStandardMaterial color="#333" />
            </mesh>
        </group>
    );
};
