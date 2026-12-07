declare module 'yuka' {
  export class Vector3 {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    copy(vector: Vector3): this;
  }

  export interface SteeringBehavior {
    calculate(vehicle: Vehicle, force: Vector3, delta: number): Vector3;
  }

  export class SteeringManager {
    add(behavior: SteeringBehavior): this;
    clear(): this;
  }

  export class Vehicle {
    position: Vector3;
    velocity: Vector3;
    maxSpeed: number;
    maxForce: number;
    mass: number;
    steering: SteeringManager;
    update(delta: number): this;
  }

  export class SeekBehavior implements SteeringBehavior {
    target: Vector3;
    constructor(target?: Vector3);
    calculate(vehicle: Vehicle, force: Vector3, delta: number): Vector3;
  }

  export class FleeBehavior implements SteeringBehavior {
    target: Vector3;
    constructor(target?: Vector3);
    calculate(vehicle: Vehicle, force: Vector3, delta: number): Vector3;
  }
}
