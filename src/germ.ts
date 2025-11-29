export class Germ {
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
  private sizeVariationSpeed: number; // Speed of size oscillation
  private sizeVariationAmount: number; // How much size varies (0.9 to 1.1)
  private directionChangeTimer: number = 0;
  private directionChangeInterval: number = 2000 + Math.random() * 3000; // Change direction every 2-5 seconds
  private fadeOutTimer: number = 0; // Timer for fade-out animation
  private isFadingOut: boolean = false;
  private baseSpeed: number; // Store original speed
  public hasBeenScored: boolean = false; // Track if already scored to prevent multiple scoring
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
    
    // Size: 10-30% of main blob, then 40% bigger for more ethereal presence
    const sizeRatio = (0.1 + Math.random() * 0.2) * 1.4; // 0.14 to 0.42 (40% bigger)
    this.radius = mainBlobRadius * sizeRatio;
    
    // Randomize shape complexity (8-16 points)
    this.numPoints = 8 + Math.floor(Math.random() * 9); // 8 to 16 points
    
    // Light grey color
    this.fillR = parseInt('C0', 16);  // 192
    this.fillG = parseInt('C0', 16);  // 192
    this.fillB = parseInt('C0', 16);  // 192
    
    // Calculate border color (darker version)
    this.borderR = Math.max(0, this.fillR - 30);
    this.borderG = Math.max(0, this.fillG - 30);
    this.borderB = Math.max(0, this.fillB - 30);
    
    // Morph amplitude scales with radius - increased significantly for more variation
    this.morphAmplitude = this.radius * (0.25 + Math.random() * 0.20); // 0.25 to 0.45, randomized per creature (more dramatic shape changes)
    
    // Random morph speed (0.5x to 2.0x speed)
    this.morphSpeed = 0.5 + Math.random() * 1.5;
    
    // Random wave parameters for unique movement patterns
    this.wave1Speed = 0.4 + Math.random() * 0.4; // 0.4 to 0.8
    this.wave2Speed = 0.6 + Math.random() * 0.4; // 0.6 to 1.0
    this.wave1Frequency = 1 + Math.floor(Math.random() * 3); // 1, 2, or 3
    this.wave2Frequency = 2 + Math.floor(Math.random() * 3); // 2, 3, or 4
    
    // Random size variation parameters - increased for more dramatic changes
    this.sizeVariationSpeed = 0.2 + Math.random() * 0.5; // 0.2 to 0.7 (wider range, includes slower speeds)
    this.sizeVariationAmount = 0.15 + Math.random() * 0.15; // 0.15 to 0.30 (15% to 30% size variation - doubled)
    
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
    this.hasBeenScored = true; // Mark as scored to prevent multiple scoring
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

  /**
   * Shrink the germ when being consumed by a stenta
   */
  public shrink(amount: number): void {
    const minRadius = 1.0; // Minimum radius before disappearing
    this.radius = Math.max(minRadius, this.radius - amount);
    
    // If very small, mark for removal
    if (this.radius <= minRadius) {
      this.startFadeOut();
    }
  }

  public update(deltaTime: number, otherCreatures: Array<{ getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean; isPointNearBody?: ((x: number, y: number, margin: number) => boolean) | null; getAvoidanceMarginForPoint?: (x: number, y: number) => number }>, mainBlob: { getX: () => number; getY: () => number; getRadius: () => number } | null): void {
    // Don't update if fading out
    if (this.isFadingOut) {
      this.fadeOutTimer += deltaTime;
      return;
    }

    // Update morphing animation time with random speed
    this.morphTime += deltaTime * 0.001 * this.morphSpeed;
    
    // Check for nearby entities to avoid
    const avoidanceRadius = this.radius * 4; // Detection radius for other germs
    const mainBlobAvoidanceRadius = 100; // 100px threshold for main blob (increased from 50px for earlier detection)
    const blobMaxSpeed = 0.06; // Blob's max speed
    const maxAvoidanceSpeed = blobMaxSpeed * 2; // 2x blob's max speed (0.12)
    let avoidanceX = 0;
    let avoidanceY = 0;
    let hasAvoidance = false;
    
    // Avoid other creatures (germs, worms, and stentas)
    for (const other of otherCreatures) {
      if (other.shouldRemove()) continue; // Skip fading out creatures
      
      const dx = other.getX() - this.x;
      const dy = other.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // Skip self by checking if distance is very small (same position)
      if (distance < 0.1) continue;
      
      // Check if this is a stenta (has isPointNearBody method) - check against entire body
      const otherAsAny = other as any;
      if (otherAsAny.isPointNearBody && typeof otherAsAny.isPointNearBody === 'function') {
        // For stentas, check if we're in their field of vision (being hunted)
        // If we're being hunted, DON'T evade - stentas are predators!
        const isBeingHunted = otherAsAny.isPointInFieldOfVision && 
                              typeof otherAsAny.isPointInFieldOfVision === 'function' &&
                              otherAsAny.isPointInFieldOfVision(this.x, this.y);
        
        if (!isBeingHunted) {
          // Only avoid stentas if NOT being hunted (outside field of vision)
          // Get position-specific avoidance margin (stronger near head)
          const stentaAvoidanceRadius = otherAsAny.getAvoidanceMarginForPoint 
            ? otherAsAny.getAvoidanceMarginForPoint(this.x, this.y)
            : 120; // Fallback to base margin
          
          // Check if within avoidance radius (similar to zoa avoidance)
          if (distance < stentaAvoidanceRadius && distance > 0) {
            // Calculate avoidance strength similar to zoa avoidance
            const avoidanceStrength = (stentaAvoidanceRadius - distance) / stentaAvoidanceRadius;
            
            // Stronger avoidance vector (similar to zoa)
            avoidanceX -= (dx / distance) * avoidanceStrength;
            avoidanceY -= (dy / distance) * avoidanceStrength;
            hasAvoidance = true;
          }
        }
        // If being hunted, don't add avoidance - let the stenta catch us!
      } else {
        // Standard circular avoidance for other creatures
        if (distance < avoidanceRadius && distance > 0) {
          // Normalize and invert (point away from other creature)
          const avoidanceStrength = (avoidanceRadius - distance) / avoidanceRadius; // Stronger when closer
          avoidanceX -= (dx / distance) * avoidanceStrength;
          avoidanceY -= (dy / distance) * avoidanceStrength;
          hasAvoidance = true;
        }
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

  /**
   * Generate inset points by moving each point inward along its normal vector
   */
  private generateInsetPoints(points: { x: number; y: number }[], insetAmount: number): { x: number; y: number }[] {
    const insetPoints: { x: number; y: number }[] = [];
    
    for (let i = 0; i < points.length; i++) {
      const prev = points[(i - 1 + points.length) % points.length];
      const curr = points[i];
      const next = points[(i + 1) % points.length];
      
      // Calculate edge vectors
      const edge1X = curr.x - prev.x;
      const edge1Y = curr.y - prev.y;
      const edge2X = next.x - curr.x;
      const edge2Y = next.y - curr.y;
      
      // Normalize edge vectors
      const len1 = Math.sqrt(edge1X * edge1X + edge1Y * edge1Y);
      const len2 = Math.sqrt(edge2X * edge2X + edge2Y * edge2Y);
      
      if (len1 > 0 && len2 > 0) {
        const norm1X = -edge1Y / len1; // Perpendicular to edge1 (pointing inward)
        const norm1Y = edge1X / len1;
        const norm2X = -edge2Y / len2; // Perpendicular to edge2 (pointing inward)
        const norm2Y = edge2X / len2;
        
        // Average the two normals for smooth inset
        const avgNormX = (norm1X + norm2X) / 2;
        const avgNormY = (norm1Y + norm2Y) / 2;
        const avgNormLen = Math.sqrt(avgNormX * avgNormX + avgNormY * avgNormY);
        
        if (avgNormLen > 0) {
          // Normalize and apply inset
          const insetX = curr.x + (avgNormX / avgNormLen) * insetAmount;
          const insetY = curr.y + (avgNormY / avgNormLen) * insetAmount;
          insetPoints.push({ x: insetX, y: insetY });
        } else {
          insetPoints.push({ x: curr.x, y: curr.y });
        }
      } else {
        insetPoints.push({ x: curr.x, y: curr.y });
      }
    }
    
    return insetPoints;
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Set opacity based on fade-out state
    const savedAlpha = ctx.globalAlpha;
    const fadeProgress = this.getFadeOutProgress();
    ctx.globalAlpha = savedAlpha * 0.75 * fadeProgress; // 75% opacity for slight transparency, multiplied by any parent alpha
    
    // Calculate size variation over time (smooth oscillation)
    const sizeVariation = 1.0 + Math.sin(this.morphTime * this.sizeVariationSpeed) * this.sizeVariationAmount;
    const currentBaseRadius = this.radius * sizeVariation;
    
    // Generate shape points with morphing
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      
      // Use randomized wave patterns for unique shapes
      const wave1 = Math.sin(this.morphTime * this.wave1Speed + angle * this.wave1Frequency) * 0.5;
      const wave2 = Math.sin(this.morphTime * this.wave2Speed + angle * this.wave2Frequency) * 0.3;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2) * this.morphAmplitude;
      const currentRadius = currentBaseRadius + morphOffset;
      
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      
      points.push({ x, y });
    }

    // Draw gradient layers for depth
    const gradientLayers = 6;
    const maxInset = currentBaseRadius * 0.3; // Maximum inset distance (scales with size variation)
    
    // Base color - much darker (innermost) for strong 3D effect
    const baseR = Math.max(0, this.fillR - 60);
    const baseG = Math.max(0, this.fillG - 60);
    const baseB = Math.max(0, this.fillB - 60);
    
    // Lightest color at edges - brighter for strong 3D effect
    const lightR = Math.min(255, this.fillR + 30);
    const lightG = Math.min(255, this.fillG + 30);
    const lightB = Math.min(255, this.fillB + 30);
    
    // Draw outer shape with lightest color first (very transparent background)
    const outerColor = `rgba(${lightR}, ${lightG}, ${lightB}, 0.05)`;
    
    this.drawBlobShape(ctx, points);
    ctx.fillStyle = outerColor;
    ctx.fill();
    
    // Draw progressively inset darker layers (very transparent)
    let currentPoints = points;
    for (let layer = 1; layer <= gradientLayers; layer++) {
      const insetProgress = layer / gradientLayers; // 1 = fully inset (base color)
      
      // Calculate color: darker as we go inward
      const lightness = 1.0 - insetProgress;
      const r = baseR + Math.floor((lightR - baseR) * lightness);
      const g = baseG + Math.floor((lightG - baseG) * lightness);
      const b = baseB + Math.floor((lightB - baseB) * lightness);
      // Very transparent background for ethereal feel
      const color = `rgba(${r}, ${g}, ${b}, 0.05)`;
      
      // Generate inset points for this layer
      const layerInset = maxInset / gradientLayers;
      currentPoints = this.generateInsetPoints(currentPoints, layerInset);
      
      // Draw inset layer
      this.drawBlobShape(ctx, currentPoints);
      ctx.fillStyle = color;
      ctx.fill();
    }
    
    // Draw border with lighter, more opaque version of fill color
    this.drawBlobShape(ctx, points);
    
    // Lighter, more opaque border - lighten the fill color by adding 40
    const borderR = Math.min(255, this.fillR + 40);
    const borderG = Math.min(255, this.fillG + 40);
    const borderB = Math.min(255, this.fillB + 40);
    const borderColor = `rgba(${borderR}, ${borderG}, ${borderB}, 0.7)`;
    
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // Restore alpha
    ctx.globalAlpha = savedAlpha;
  }
}

