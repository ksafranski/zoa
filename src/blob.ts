export class Blob {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private targetX: number | null = null;
  private targetY: number | null = null;
  private radius: number = 30;
  private maxSpeed: number = 0.4; // pixels per millisecond (increased for faster movement)
  private minSpeed: number = 0.008; // Minimum speed - never fully stops (slick surface effect)
  private acceleration: number = 0.0006; // acceleration rate (faster for brief acceleration phase)
  private deceleration: number = 0.00015; // deceleration rate (slower for longer, smoother deceleration)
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

  public setTarget(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
  }

  public update(deltaTime: number): void {
    // Update morphing animation time
    this.morphTime += deltaTime * 0.001; // Convert to seconds for smoother animation
    
    if (this.targetX === null || this.targetY === null) {
      // No target, decelerate to minimum speed (slick surface - never fully stops)
      this.decelerateToMinimum(deltaTime);
    } else {
      // Calculate direction to target
      const dx = this.targetX - this.x;
      const dy = this.targetY - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // If very close to target, clear target but continue drifting
      if (distance < 3) {
        this.targetX = null;
        this.targetY = null;
        // Continue with current velocity - will decelerate to minimum speed
        this.decelerateToMinimum(deltaTime);
      } else {
        // Normalize direction
        const dirX = dx / distance;
        const dirY = dy / distance;

        // Calculate appropriate speed based on distance
        // Speed scales more linearly with distance for more constant relative speed
        const minDistance = 20; // Below this, use a reasonable minimum speed
        const maxDistance = 500; // Above this, use max speed
        
        // Calculate peak speed based on distance (more linear scaling)
        let peakSpeed = this.minSpeed;
        
        // For very short distances, still use a reasonable speed (not always minimum)
        if (distance <= minDistance) {
          // Scale from minimum to a reasonable speed for short distances
          // Even short distances get decent speed
          const shortSpeed = this.minSpeed + (this.maxSpeed * 0.4 - this.minSpeed) * (distance / minDistance);
          peakSpeed = Math.max(this.minSpeed, shortSpeed);
        } else if (distance >= maxDistance) {
          peakSpeed = this.maxSpeed;
        } else {
          // More linear interpolation for constant relative speed
          const t = (distance - minDistance) / (maxDistance - minDistance);
          // Use a more linear curve for more constant speed
          const linearT = Math.pow(t, 0.6); // More linear for constant relative speed
          peakSpeed = this.minSpeed + (this.maxSpeed - this.minSpeed) * linearT;
        }

        // On slick surface: accelerate briefly, then decelerate for most of the journey
        // Start decelerating later to maintain more constant speed
        const decelerationStartRatio = 0.5; // Start decelerating at 50% of remaining distance (was 60%)
        
        // Calculate desired speed with smooth deceleration curve
        // The deceleration should feel very gradual and start early
        let desiredSpeed = peakSpeed;
        
        // Always apply deceleration curve based on distance
        // This creates a smooth, gradual slowdown that starts early
        const maxDecelDistance = distance * decelerationStartRatio;
        
        if (distance < maxDecelDistance) {
          // Smooth deceleration phase - most of the journey
          // Use a very smooth quintic ease-out curve for gradual deceleration
          const decelProgress = distance / maxDecelDistance;
          
          // Quintic ease-out for extra smoothness
          const easeOut = 1 - Math.pow(1 - decelProgress, 5);
          
          // Blend from peak speed down to minimum speed smoothly
          desiredSpeed = this.minSpeed + (peakSpeed - this.minSpeed) * easeOut;
        } else {
          // Brief acceleration phase - only at the start
          // Use the peak speed calculated from distance
          desiredSpeed = peakSpeed;
        }
        
        // Ensure we don't go below minimum speed
        if (desiredSpeed < this.minSpeed) {
          desiredSpeed = this.minSpeed;
        }

        // Accelerate/decelerate towards target with distance-based speed
        this.accelerateToSpeed(dirX, dirY, desiredSpeed, deltaTime);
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
      this.x = this.radius; // Move blob back inside bounds
      this.vx = -this.vx; // Reflect x velocity (angle of incidence = angle of reflection)
      hitWall = true;
    }
    
    // Right wall collision
    if (this.x + this.radius > this.maxWidth) {
      this.x = this.maxWidth - this.radius; // Move blob back inside bounds
      this.vx = -this.vx; // Reflect x velocity
      hitWall = true;
    }
    
    // Top wall collision
    if (this.y - this.radius < 0) {
      this.y = this.radius; // Move blob back inside bounds
      this.vy = -this.vy; // Reflect y velocity
      hitWall = true;
    }
    
    // Bottom wall collision
    if (this.y + this.radius > this.maxHeight) {
      this.y = this.maxHeight - this.radius; // Move blob back inside bounds
      this.vy = -this.vy; // Reflect y velocity
      hitWall = true;
    }
    
    // Clear target when hitting a wall so blob just drifts
    if (hitWall) {
      this.targetX = null;
      this.targetY = null;
    }
  }

  private accelerate(dirX: number, dirY: number, deltaTime: number): void {
    this.accelerateToSpeed(dirX, dirY, this.maxSpeed, deltaTime);
  }

  private accelerateToSpeed(dirX: number, dirY: number, targetSpeed: number, deltaTime: number): void {
    // Calculate desired velocity
    const desiredVx = dirX * targetSpeed;
    const desiredVy = dirY * targetSpeed;

    // Calculate velocity difference
    const dvx = desiredVx - this.vx;
    const dvy = desiredVy - this.vy;

    // Apply smooth acceleration with easing
    // Use a factor that creates smooth acceleration curve
    const accelFactor = this.acceleration * deltaTime;
    const accelX = dvx * Math.min(1, accelFactor);
    const accelY = dvy * Math.min(1, accelFactor);

    this.vx += accelX;
    this.vy += accelY;

    // Clamp to target speed
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > targetSpeed) {
      this.vx = (this.vx / speed) * targetSpeed;
      this.vy = (this.vy / speed) * targetSpeed;
    }
  }

  private decelerateToMinimum(deltaTime: number): void {
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    
    if (speed > this.minSpeed) {
      // Apply smooth deceleration with easing, but never below minimum speed
      // Use a factor that creates smooth deceleration curve
      const decelFactor = this.deceleration * deltaTime;
      const newSpeed = Math.max(this.minSpeed, speed * (1 - Math.min(1, decelFactor)));
      
      // Maintain direction while reducing speed smoothly
      if (speed > 0.001) {
        this.vx = (this.vx / speed) * newSpeed;
        this.vy = (this.vy / speed) * newSpeed;
      } else {
        // If somehow stopped, give it a tiny random drift
        const angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(angle) * this.minSpeed;
        this.vy = Math.sin(angle) * this.minSpeed;
      }
    } else if (speed < this.minSpeed * 0.9) {
      // If speed dropped too low, gently accelerate to minimum speed
      // This maintains the slick surface effect
      if (speed > 0.001) {
        const dirX = this.vx / speed;
        const dirY = this.vy / speed;
        this.vx = dirX * this.minSpeed;
        this.vy = dirY * this.minSpeed;
      } else {
        // Give it a tiny drift if somehow stopped
        const angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(angle) * this.minSpeed;
        this.vy = Math.sin(angle) * this.minSpeed;
      }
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

