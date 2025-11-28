export class SmallBlob {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private radius: number;
  private speed: number; // Constant speed, relative to size
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0;
  private numPoints: number; // Random number of points for varied shapes
  private morphAmplitude: number; // Scaled by radius
  private morphSpeed: number; // Random morph speed multiplier
  private wave1Speed: number; // Random wave 1 speed
  private wave2Speed: number; // Random wave 2 speed
  private wave1Frequency: number; // Random wave 1 frequency
  private wave2Frequency: number; // Random wave 2 frequency
  private directionChangeTimer: number = 0;
  private directionChangeInterval: number = 2000 + Math.random() * 3000; // Change direction every 2-5 seconds
  private fadeOutTimer: number = 0; // Timer for fade-out animation
  private isFadingOut: boolean = false;
  private baseSpeed: number; // Store original speed
  private hasBeenCaught: boolean = false; // Track if already caught to prevent multiple scoring
  private currentSpeed: number; // Current speed (can be boosted when avoiding)
  private pullForceX: number = 0; // External pull force X component
  private pullForceY: number = 0; // External pull force Y component
  private isBeingPulled: boolean = false; // Track if being pulled by blob hairs
  private fillR: number; // Fill color red component
  private fillG: number; // Fill color green component
  private fillB: number; // Fill color blue component
  private borderR: number; // Border color red component
  private borderG: number; // Border color green component
  private borderB: number; // Border color blue component

  constructor(x: number, y: number, maxWidth: number, maxHeight: number, mainBlobRadius: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    
    // Size: 10-30% of main blob
    const sizeRatio = 0.1 + Math.random() * 0.2; // 0.1 to 0.3
    this.radius = mainBlobRadius * sizeRatio;
    
    // Randomize shape complexity (8-16 points)
    this.numPoints = 8 + Math.floor(Math.random() * 9); // 8 to 16 points
    
    // All creatures are greyish teal
    this.fillR = parseInt('A0', 16);  // 160
    this.fillG = parseInt('C8', 16);  // 200
    this.fillB = parseInt('C8', 16);  // 200
    
    // Calculate border color (darker version)
    this.borderR = Math.max(0, this.fillR - 30);
    this.borderG = Math.max(0, this.fillG - 30);
    this.borderB = Math.max(0, this.fillB - 30);
    
    // Morph amplitude scales with radius - increased for more variation
    this.morphAmplitude = this.radius * (0.18 + Math.random() * 0.12); // 0.18 to 0.30, randomized per creature
    
    // Random morph speed (0.5x to 2.0x speed)
    this.morphSpeed = 0.5 + Math.random() * 1.5;
    
    // Random wave parameters for unique movement patterns
    this.wave1Speed = 0.4 + Math.random() * 0.4; // 0.4 to 0.8
    this.wave2Speed = 0.6 + Math.random() * 0.4; // 0.6 to 1.0
    this.wave1Frequency = 1 + Math.floor(Math.random() * 3); // 1, 2, or 3
    this.wave2Frequency = 2 + Math.floor(Math.random() * 3); // 2, 3, or 4
    
    // Speed: base speed relative to size (larger = faster)
    // Base speed is slightly faster than blob's drift speed (0.008)
    // Scale from 0.01 (smallest) to 0.015 (largest) - same as original idle speeds
    const baseSpeed = 0.01;
    const speedRange = 0.005;
    const sizeFactor = (this.radius - mainBlobRadius * 0.1) / (mainBlobRadius * 0.2); // 0 to 1
    this.baseSpeed = baseSpeed + speedRange * sizeFactor;
    this.currentSpeed = this.baseSpeed;
    this.speed = this.currentSpeed;
    
    // Initialize random direction
    const angle = Math.random() * Math.PI * 2;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  public getRadius(): number {
    return this.radius;
  }

  public isCollidingWith(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const combinedRadius = this.radius + mainBlob.getRadius();
    return distance < combinedRadius;
  }
  
  public isUnderBlob(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // Consider creature "under" blob if it's within the blob's radius (not just touching edge)
    return distance < mainBlob.getRadius() * 0.8;
  }

  public startFadeOut(): void {
    this.hasBeenCaught = true; // Mark as caught to prevent multiple scoring
    this.isFadingOut = true;
    this.fadeOutTimer = 0;
  }

  public getFadeOutProgress(): number {
    if (!this.isFadingOut) return 1.0;
    const fadeDuration = 1; // Instant disappear (1ms)
    return Math.max(0, 1.0 - (this.fadeOutTimer / fadeDuration));
  }

  public shouldRemove(): boolean {
    return this.isFadingOut && this.fadeOutTimer >= 1; // Remove instantly
  }

  public applyPullForce(pullX: number, pullY: number): void {
    this.pullForceX = pullX;
    this.pullForceY = pullY;
    this.isBeingPulled = true;
  }

  public clearPullForce(): void {
    this.pullForceX = 0;
    this.pullForceY = 0;
    this.isBeingPulled = false;
  }

  public update(deltaTime: number, otherSmallBlobs: SmallBlob[], mainBlob: { getX: () => number; getY: () => number; getRadius: () => number } | null): void {
    // Don't update if fading out
    if (this.isFadingOut) {
      this.fadeOutTimer += deltaTime;
      return;
    }

    // Update morphing animation time with random speed
    this.morphTime += deltaTime * 0.001 * this.morphSpeed;
    
    // Check for nearby entities to avoid
    const avoidanceRadius = this.radius * 4; // Detection radius for other small blobs
    const mainBlobAvoidanceRadius = 100; // 100px threshold for main blob (increased from 50px for earlier detection)
    const blobMaxSpeed = 0.06; // Blob's max speed
    const maxAvoidanceSpeed = blobMaxSpeed * 2; // 2x blob's max speed (0.12)
    let avoidanceX = 0;
    let avoidanceY = 0;
    let hasAvoidance = false;
    
    // Avoid other small blobs
    for (const other of otherSmallBlobs) {
      if (other === this || other.isFadingOut) continue; // Skip self and fading out blobs
      
      const dx = other.getX() - this.x;
      const dy = other.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If too close, add avoidance vector
      if (distance < avoidanceRadius && distance > 0) {
        // Normalize and invert (point away from other blob)
        const avoidanceStrength = (avoidanceRadius - distance) / avoidanceRadius; // Stronger when closer
        avoidanceX -= (dx / distance) * avoidanceStrength;
        avoidanceY -= (dy / distance) * avoidanceStrength;
        hasAvoidance = true;
      }
    }
    
    // Avoid main blob (50px threshold) with dynamic speed boost
    if (mainBlob) {
      const dx = mainBlob.getX() - this.x;
      const dy = mainBlob.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If within 50px, activate avoidance and speed boost based on proximity
      if (distance < mainBlobAvoidanceRadius && distance > 0) {
        const avoidanceStrength = (mainBlobAvoidanceRadius - distance) / mainBlobAvoidanceRadius;
        avoidanceX -= (dx / distance) * avoidanceStrength;
        avoidanceY -= (dy / distance) * avoidanceStrength;
        hasAvoidance = true;
        
        // Speed scales with proximity: closer = faster, up to 2x blob max speed
        // When at 50px: base speed, when very close: maxAvoidanceSpeed (0.12)
        const proximityFactor = 1.0 - (distance / mainBlobAvoidanceRadius); // 0 at 50px, 1 at 0px
        this.currentSpeed = this.baseSpeed + (maxAvoidanceSpeed - this.baseSpeed) * proximityFactor;
        this.speed = this.currentSpeed;
      } else {
        // Not avoiding blob, return to base speed
        this.currentSpeed = this.baseSpeed;
        this.speed = this.currentSpeed;
      }
    } else {
      // No main blob, return to base speed
      this.currentSpeed = this.baseSpeed;
      this.speed = this.currentSpeed;
    }
    
    // Update direction change timer
    this.directionChangeTimer += deltaTime;
    
    // Check if we need to change direction (randomly, near edges, or for avoidance)
    const margin = this.radius + 5; // Safety margin from edges
    const nearLeftEdge = this.x - margin < 0;
    const nearRightEdge = this.x + margin > this.maxWidth;
    const nearTopEdge = this.y - margin < 0;
    const nearBottomEdge = this.y + margin > this.maxHeight;
    
    const nearEdge = nearLeftEdge || nearRightEdge || nearTopEdge || nearBottomEdge;
    
    // Change direction if near edge, avoidance needed, or timer expired
    if (nearEdge || hasAvoidance || this.directionChangeTimer >= this.directionChangeInterval) {
      // Calculate current direction angle
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      let currentAngle: number;
      if (currentSpeed > 0.001) {
        currentAngle = Math.atan2(this.vy, this.vx);
      } else {
        // If not moving, use a random starting angle
        currentAngle = Math.random() * Math.PI * 2;
      }
      
      // Change direction (maximum 90 degrees from current)
      let newAngle: number;
      
      if (hasAvoidance) {
        // Prioritize avoidance - turn away from nearby entities
        const avoidanceAngle = Math.atan2(avoidanceY, avoidanceX);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = avoidanceAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Clamp to maximum 90 degrees (±π/2)
        const maxTurn = Math.PI / 2; // 90 degrees
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        
        newAngle = currentAngle + angleDiff;
      } else if (nearEdge) {
        // When near edge, choose direction away from edges
        let awayX = 0;
        let awayY = 0;
        
        if (nearLeftEdge) awayX += 1;
        if (nearRightEdge) awayX -= 1;
        if (nearTopEdge) awayY += 1;
        if (nearBottomEdge) awayY -= 1;
        
        // Calculate desired angle away from edge
        const desiredAngle = Math.atan2(awayY, awayX);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Clamp to maximum 90 degrees (±π/2)
        const maxTurn = Math.PI / 2; // 90 degrees
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        
        newAngle = currentAngle + angleDiff;
      } else {
        // Random direction change within ±90 degrees
        const maxTurn = Math.PI / 2; // 90 degrees
        const randomOffset = (Math.random() - 0.5) * 2 * maxTurn; // ±90 degrees
        newAngle = currentAngle + randomOffset;
      }
      
      this.vx = Math.cos(newAngle) * this.speed;
      this.vy = Math.sin(newAngle) * this.speed;
      
      // Reset timer and set new interval (only if timer expired, not for avoidance)
      if (this.directionChangeTimer >= this.directionChangeInterval) {
        this.directionChangeTimer = 0;
        this.directionChangeInterval = 2000 + Math.random() * 3000;
      }
    }
    
    // Apply pull force if being pulled by blob hairs
    if (this.isBeingPulled) {
      const pullSpeed = 0.08; // Speed at which creature is pulled (pixels per millisecond)
      this.x += this.pullForceX * pullSpeed * deltaTime;
      this.y += this.pullForceY * pullSpeed * deltaTime;
      // Clear pull force after applying (will be set again next frame if still grabbing)
      this.clearPullForce();
    } else {
      // Normal movement
      this.x += this.vx * deltaTime;
      this.y += this.vy * deltaTime;
    }
    
    // Ensure we never touch edges (bounce back if we do)
    if (this.x - this.radius < 0) {
      this.x = this.radius;
      this.vx = Math.abs(this.vx); // Ensure moving right
    }
    if (this.x + this.radius > this.maxWidth) {
      this.x = this.maxWidth - this.radius;
      this.vx = -Math.abs(this.vx); // Ensure moving left
    }
    if (this.y - this.radius < 0) {
      this.y = this.radius;
      this.vy = Math.abs(this.vy); // Ensure moving down
    }
    if (this.y + this.radius > this.maxHeight) {
      this.y = this.maxHeight - this.radius;
      this.vy = -Math.abs(this.vy); // Ensure moving up
    }
  }

  /**
   * Draw small blob shape from points
   */
  private drawBlobShape(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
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
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Set opacity based on fade-out state
    const savedAlpha = ctx.globalAlpha;
    const fadeProgress = this.getFadeOutProgress();
    ctx.globalAlpha = fadeProgress;
    
    // Generate shape points with morphing
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      
      // Use randomized wave patterns for unique shapes
      const wave1 = Math.sin(this.morphTime * this.wave1Speed + angle * this.wave1Frequency) * 0.5;
      const wave2 = Math.sin(this.morphTime * this.wave2Speed + angle * this.wave2Frequency) * 0.3;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2) * this.morphAmplitude;
      const currentRadius = this.radius + morphOffset;
      
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      
      points.push({ x, y });
    }

    // Draw blob shape with size-based colors
    this.drawBlobShape(ctx, points);
    
    // Use stored colors (calculated once in constructor based on size)
    const fillColor = `#${this.fillR.toString(16).padStart(2, '0')}${this.fillG.toString(16).padStart(2, '0')}${this.fillB.toString(16).padStart(2, '0')}`;
    
    ctx.fillStyle = fillColor;
    ctx.fill();
    
    // Draw border with stored darker color
    this.drawBlobShape(ctx, points);
    
    const borderColor = `#${this.borderR.toString(16).padStart(2, '0')}${this.borderG.toString(16).padStart(2, '0')}${this.borderB.toString(16).padStart(2, '0')}`;
    
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    
    // Restore alpha
    ctx.globalAlpha = savedAlpha;
  }
}

