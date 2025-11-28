export class Blob {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private radius: number = 30;
  private baseMaxSpeed: number = 0.08; // Base max speed (pixels per millisecond) - slower movement
  private maxSpeed: number = 0.08; // Current max speed (scaled by distance)
  private minSpeed: number = 0.01; // Minimum drift speed - gentle drift
  private accelerationTime: number = 300; // Quick acceleration phase (ms)
  private baseDecelerationTime: number = 3500; // Base deceleration time (ms) - scales with distance
  private decelerationTime: number = 3500; // Current deceleration time (scaled by distance)
  private movePhase: 'accelerating' | 'maintaining' | 'decelerating' | 'drifting' = 'drifting';
  private phaseTimer: number = 0;
  private targetVx: number = 0;
  private targetVy: number = 0;
  private targetX: number | null = null;
  private targetY: number | null = null;
  private totalDistance: number = 0;
  private maintainingTime: number = 0;
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0; // Time for morphing animation
  private numPoints: number = 16; // Number of points for amoeba shape
  private morphAmplitude: number = 8; // How much the shape can morph (subtle)

  constructor(x: number, y: number, maxWidth: number, maxHeight: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  /**
   * Calculate speed multiplier based on distance in blob widths
   * 1 blob width = slower (0.5x), 5+ blob widths = faster (1.5x)
   */
  private calculateSpeedMultiplier(distance: number): number {
    const blobWidth = this.radius * 2;
    const distanceInWidths = distance / blobWidth;
    
    // Scale from 0.5x at 1 width to 1.5x at 5+ widths
    // Use smooth curve: 0.5 + (distanceInWidths - 1) / 4 * 1.0
    // Clamp between 0.5 and 1.5
    const multiplier = Math.max(0.5, Math.min(1.5, 0.5 + (distanceInWidths - 1) / 4 * 1.0));
    return multiplier;
  }

  /**
   * Calculate deceleration time based on distance
   * Shorter distances = faster deceleration (shorter time)
   * Longer distances = slower deceleration (longer time)
   */
  private calculateDecelerationTime(distance: number): number {
    const blobWidth = this.radius * 2;
    const distanceInWidths = distance / blobWidth;
    
    // Scale deceleration time: shorter for short distances, longer for long distances
    // At 1 blob width: 0.3x deceleration time (faster deceleration)
    // At 5+ blob widths: 1.0x deceleration time (normal deceleration)
    // Use smooth curve: 0.3 + (distanceInWidths - 1) / 4 * 0.7
    // Clamp between 0.3 and 1.0
    const timeMultiplier = Math.max(0.3, Math.min(1.0, 0.3 + (distanceInWidths - 1) / 4 * 0.7));
    return this.baseDecelerationTime * timeMultiplier;
  }

  public setTarget(x: number, y: number): void {
    // Calculate direction from blob to click point
    const dx = x - this.x;
    const dy = y - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance > 0) {
      // Store target position and total distance
      this.targetX = x;
      this.targetY = y;
      this.totalDistance = distance;
      
      // Calculate speed multiplier based on distance in blob widths
      const speedMultiplier = this.calculateSpeedMultiplier(distance);
      this.maxSpeed = this.baseMaxSpeed * speedMultiplier;
      // Scale minSpeed proportionally
      this.minSpeed = 0.01 * speedMultiplier;
      
      // Calculate deceleration time based on distance (shorter distances = faster deceleration)
      this.decelerationTime = this.calculateDecelerationTime(distance);
      
      // Set target velocity in the direction of the click
      this.targetVx = (dx / distance) * this.maxSpeed;
      this.targetVy = (dy / distance) * this.maxSpeed;
      
      // Calculate distance needed for acceleration (approximate)
      // Using average speed during acceleration with ease-out curve (1 - (1-t)^3)
      // Average speed ≈ maxSpeed * 0.75 (integrated ease-out curve)
      const avgAccelSpeed = this.maxSpeed * 0.75;
      const accelDistance = avgAccelSpeed * this.accelerationTime;
      
      // Calculate distance needed for deceleration (approximate)
      // Average speed during deceleration (linear ease-in: 1 - t)
      const avgDecelSpeed = (this.maxSpeed + this.minSpeed) / 2;
      const decelDistance = avgDecelSpeed * this.decelerationTime;
      
      // Calculate maintained speed phase duration
      const totalPhaseDistance = accelDistance + decelDistance;
      if (distance > totalPhaseDistance) {
        // We have room for a maintained speed phase
        const maintainingDistance = distance - totalPhaseDistance;
        this.maintainingTime = maintainingDistance / this.maxSpeed;
      } else {
        // Distance is too short for full accel/decel phases
        // No maintained speed phase - will transition directly from accel to decel
        // The phases will naturally adjust as we approach the target
        this.maintainingTime = 0;
      }
      
      // Start acceleration phase
      this.movePhase = 'accelerating';
      this.phaseTimer = 0;
    }
  }

  public update(deltaTime: number): void {
    // Update morphing animation time
    this.morphTime += deltaTime * 0.001;
    
    // Update phase timer
    this.phaseTimer += deltaTime;
    
    // Handle movement phases
    if (this.movePhase === 'accelerating') {
      // Quick acceleration phase
      const progress = Math.min(1, this.phaseTimer / this.accelerationTime);
      // Ease out curve for smooth acceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      
      this.vx = this.targetVx * eased;
      this.vy = this.targetVy * eased;
      
      // Check if we need to start decelerating early based on distance
      let shouldTransition = false;
      if (this.targetX !== null && this.targetY !== null && this.maintainingTime === 0) {
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        // Calculate distance needed for deceleration
        const avgDecelSpeed = (this.maxSpeed + this.minSpeed) / 2;
        const decelDistance = avgDecelSpeed * this.decelerationTime;
        
        // Start decelerating early if we're close enough
        if (distanceToTarget <= decelDistance) {
          shouldTransition = true;
        }
      }
      
      // Transition to maintaining or decelerating when acceleration completes or early if needed
      if (progress >= 1 || shouldTransition) {
        // Ensure we're at max speed (or current speed if transitioning early)
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 0.001) {
          const dirX = this.vx / speed;
          const dirY = this.vy / speed;
          // If transitioning early, use current speed; otherwise use max speed
          const targetSpeed = shouldTransition ? speed : this.maxSpeed;
          this.vx = dirX * targetSpeed;
          this.vy = dirY * targetSpeed;
        }
        
        // Transition to maintaining phase if we have one, otherwise go straight to decelerating
        if (this.maintainingTime > 0 && !shouldTransition) {
          this.movePhase = 'maintaining';
          this.phaseTimer = 0;
        } else {
          this.movePhase = 'decelerating';
          this.phaseTimer = 0;
        }
      }
    } else if (this.movePhase === 'maintaining') {
      // Maintain max speed phase
      // Keep velocity at max speed in the target direction
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (speed > 0.001) {
        const dirX = this.vx / speed;
        const dirY = this.vy / speed;
        this.vx = dirX * this.maxSpeed;
        this.vy = dirY * this.maxSpeed;
      }
      
      // Check distance to target and transition early if needed
      if (this.targetX !== null && this.targetY !== null) {
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        // Calculate distance needed for deceleration
        const avgDecelSpeed = (this.maxSpeed + this.minSpeed) / 2;
        const decelDistance = avgDecelSpeed * this.decelerationTime;
        
        // Start decelerating when we're close enough OR when maintaining phase completes
        if (distanceToTarget <= decelDistance || this.phaseTimer >= this.maintainingTime) {
          this.movePhase = 'decelerating';
          this.phaseTimer = 0;
        }
      } else if (this.phaseTimer >= this.maintainingTime) {
        // Fallback: transition when maintaining phase completes
        this.movePhase = 'decelerating';
        this.phaseTimer = 0;
      }
    } else if (this.movePhase === 'decelerating') {
      // Deceleration phase - time scales with distance
      const progress = Math.min(1, this.phaseTimer / this.decelerationTime);
      // Ease in curve for smooth deceleration
      const eased = 1 - progress;
      
      // Calculate current speed (from maxSpeed down to minSpeed)
      const currentSpeed = this.minSpeed + (this.maxSpeed - this.minSpeed) * eased;
      
      // Apply speed to velocity direction
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (speed > 0.001) {
        const dirX = this.vx / speed;
        const dirY = this.vy / speed;
        this.vx = dirX * currentSpeed;
        this.vy = dirY * currentSpeed;
      }
      
      // Check if we've reached the target
      if (this.targetX !== null && this.targetY !== null) {
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        // If we're very close to target, smoothly transition to drifting
        // Ensure we've slowed down enough before switching
        if (distanceToTarget < 5 && currentSpeed <= this.minSpeed * 1.5) {
          this.movePhase = 'drifting';
          this.targetX = null;
          this.targetY = null;
        }
      }
      
      // Switch to drifting phase when deceleration is complete
      if (progress >= 1) {
        this.movePhase = 'drifting';
        this.targetX = null;
        this.targetY = null;
      }
    } else {
      // Drifting phase - maintain minimum speed
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (speed > 0.001) {
        const dirX = this.vx / speed;
        const dirY = this.vy / speed;
        this.vx = dirX * this.minSpeed;
        this.vy = dirY * this.minSpeed;
      }
    }

    // Update position
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;

    // Handle wall collisions with proper angle reflection
    this.handleWallCollisions();
  }

  private handleWallCollisions(): void {
    let hitWall = false;
    
    // Left wall collision
    if (this.x - this.radius < 0) {
      this.x = this.radius;
      this.vx = -this.vx;
      hitWall = true;
    }
    
    // Right wall collision
    if (this.x + this.radius > this.maxWidth) {
      this.x = this.maxWidth - this.radius;
      this.vx = -this.vx;
      hitWall = true;
    }
    
    // Top wall collision
    if (this.y - this.radius < 0) {
      this.y = this.radius;
      this.vy = -this.vy;
      hitWall = true;
    }
    
    // Bottom wall collision
    if (this.y + this.radius > this.maxHeight) {
      this.y = this.maxHeight - this.radius;
      this.vy = -this.vy;
      hitWall = true;
    }
    
    // Switch to drifting phase when hitting a wall
    if (hitWall) {
      this.movePhase = 'drifting';
      this.targetX = null;
      this.targetY = null;
    }
  }


  public render(ctx: CanvasRenderingContext2D): void {
    // Generate amoeba shape points
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      
      // Use multiple sine waves with different frequencies and phases for organic morphing
      const wave1 = Math.sin(this.morphTime * 0.8 + angle * 2) * 0.5;
      const wave2 = Math.sin(this.morphTime * 1.2 + angle * 3) * 0.3;
      const wave3 = Math.sin(this.morphTime * 0.6 + angle * 5) * 0.2;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2 + wave3) * this.morphAmplitude;
      const currentRadius = this.radius + morphOffset;
      
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      
      points.push({ x, y });
    }

    // Create gradient
    const gradient = ctx.createRadialGradient(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      0,
      this.x,
      this.y,
      this.radius + this.morphAmplitude
    );
    gradient.addColorStop(0, '#ff6b9d');
    gradient.addColorStop(0.7, '#c44569');
    gradient.addColorStop(1, '#8b2a4a');

    // Draw amoeba shape
    ctx.fillStyle = gradient;
    ctx.beginPath();
    
    // Use quadratic curves for smooth organic shape
    for (let i = 0; i < points.length; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      const p3 = points[(i + 2) % points.length];
      
      if (i === 0) {
        ctx.moveTo(p1.x, p1.y);
      }
      
      // Calculate control point for smooth curve
      const cpX = p2.x;
      const cpY = p2.y;
      
      ctx.quadraticCurveTo(cpX, cpY, (p2.x + p3.x) / 2, (p2.y + p3.y) / 2);
    }
    
    ctx.closePath();
    ctx.fill();

    // Draw a subtle highlight on the amoeba
    const highlightGradient = ctx.createRadialGradient(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      0,
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      this.radius * 0.6
    );
    highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
    highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    
    ctx.fillStyle = highlightGradient;
    ctx.beginPath();
    ctx.arc(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      this.radius * 0.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

