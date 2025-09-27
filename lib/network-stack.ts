import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';


export class NetworkStack extends cdk.Stack {
    public readonly vpc: ec2.Vpc;
    public readonly publicSubnets: ec2.SubnetSelection;
    public readonly privateFrotendSubnets: ec2.SubnetSelection;
    public readonly privateBackendSubnets: ec2.SubnetSelection;
    public readonly isolatedDbSubnets: ec2.SubnetSelection;

    constructor(scope: Construct, id: string, props?: cdk.StackProps) {
        super(scope, id, props);

        this.vpc = new ec2.Vpc(this, 'MeanExerciseVpc', {
            vpcName: 'mean-exercise-vpc',
            ipAddresses: ec2.IpAddresses.cidr('10.0.0.0/16'),
            natGateways: 1,
            maxAzs: 2,
            subnetConfiguration: [
                {
                    name: 'Public',
                    subnetType: ec2.SubnetType.PUBLIC,
                    cidrMask: 24,
                },
                {
                    name: 'PrivateFrontend',
                    subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
                    cidrMask: 24,
                },
                {
                    name: 'PrivateBackend',
                    subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
                    cidrMask: 24,
                },
                {
                    name: 'PrivateDb',
                    subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
                    cidrMask: 24,
                },
            ],
        });

        this.publicSubnets = { subnetGroupName: 'Public' };
        this.privateFrotendSubnets = { subnetGroupName: 'PrivateFrontend' };
        this.privateBackendSubnets = { subnetGroupName: 'PrivateBackend' };
        this.isolatedDbSubnets = { subnetGroupName: 'PrivateDb' };


        new cdk.CfnOutput(this, 'VpcId', { value: this.vpc.vpcId });
        new cdk.CfnOutput(this, 'PublicSubnets', {
            value: cdk.Fn.join(',', this.vpc.selectSubnets(this.publicSubnets).subnetIds),
        });
        new cdk.CfnOutput(this, 'PrivateFrontendSubnets', {
            value: cdk.Fn.join(',', this.vpc.selectSubnets(this.privateFrotendSubnets).subnetIds),
        });
        new cdk.CfnOutput(this, 'PrivateBackendSubnets', {
            value: cdk.Fn.join(',', this.vpc.selectSubnets(this.privateBackendSubnets).subnetIds),
        });
        new cdk.CfnOutput(this, 'IsolatedDbSubnets', {
            value: cdk.Fn.join(',', this.vpc.selectSubnets(this.isolatedDbSubnets).subnetIds),
        });
    }
}
